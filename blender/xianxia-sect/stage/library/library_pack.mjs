// Packs a stop's raw arrays, writes its lamps and rebuilds the scene's index. From client/:
//
//   node ../blender/xianxia-sect/stage/library/library_pack.mjs library [pagoda site books]
//   node ../blender/xianxia-sect/stage/library/library_pack.mjs scroll [jade site]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const lib = (f) => import(pathToFileURL(path.resolve("scripts/stage", f)).href);
const { readRaw, rawToMeshes } = await lib("raw.mjs");
const { writePack } = await lib("pack-lib.mjs");
const { MeshoptSimplifier } = await import(pathToFileURL(path.resolve("node_modules/meshoptimizer/index.js")).href);
await MeshoptSimplifier.ready;

const [stop, ...names] = process.argv.slice(2);
const PARTS = { library: ["pagoda", "site", "books"], scroll: ["jade", "site", "ways"] };
/** Largest change of shape, in metres, that stays under half a pixel from the nearest point of the flight. */
const finest = { "library-pagoda": 0.014, "library-site": 0.007, "library-books": 0.006, "scroll-jade": 0.004, "scroll-site": 0.008, "scroll-ways": 0.012 };
/** The part of the path a pack can be seen from. */
const RANGE = { library: [600, 1000], scroll: [960, 1260] };
const OUT = "public/sect/stage";
const SRC = `../blender/xianxia-sect/stage/out/${stop}`;
const keep = /^(weed|cloth|lotus|glyph|slip|hinge|paper|lamp\d|pond|cat\.)/;

function lighten(m, error) {
  const n = m.positions.length / 3;
  if (m.indices.length < 300 || keep.test(m.name)) return m;
  const attrs = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) attrs[i * 6 + k] = m.normals[i * 3 + k];
    for (const [k, c] of [[3, 0], [4, 1], [5, 2]]) attrs[i * 6 + k] = m.masks[i * 4 + c] / 255;
  }
  const w = error * 5;
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(m.indices, m.positions, 3, attrs, 6, [w, w, w, w, w * 0.5, w * 0.5], new Uint8Array(n), 0, error, ["ErrorAbsolute"]);
  const [map, used] = MeshoptSimplifier.compactMesh(idx);
  const take = (a, k) => {
    const out = new a.constructor(used * k);
    for (let i = 0; i < n; i++) if (map[i] !== 0xffffffff) for (let c = 0; c < k; c++) out[map[i] * k + c] = a[i * k + c];
    return out;
  };
  return { ...m, positions: take(m.positions, 3), normals: take(m.normals, 3), uvs: take(m.uvs, 2), masks: take(m.masks, 4), tint: take(m.tint, 4), materials: take(m.materials, 1), indices: idx };
}

const write = (file, text) => {
  fs.writeFileSync(`${file}.tmp`, text);
  fs.renameSync(`${file}.tmp`, file);
};
let bytes = 0;
for (const part of names.length ? names : PARTS[stop]) {
  const id = `${stop}-${part}`;
  if (!fs.existsSync(`${SRC}/${id}.json`)) continue;
  const raw = readRaw(`${SRC}/${id}.json`);
  const before = raw.meshes.reduce((t, m) => t + m.indices.length / 3, 0);
  raw.meshes = raw.meshes.map((m) => lighten(m, finest[id]));
  const after = raw.meshes.reduce((t, m) => t + m.indices.length / 3, 0);
  const size = new Map(raw.meshes.map((m) => {
    let r = 0;
    for (const v of m.positions) r = Math.max(r, Math.abs(v));
    return [m.name, r * 2];
  }));
  const { meshes, instances } = rawToMeshes(raw, {
    levels: 3,
    edge: 0.9,
    mesh: (name) => ({ ratio: 0.2, step: Math.max(size.get(name) / 65500, size.get(name) < 1.2 ? 0.0012 : id === "library-pagoda" || id === "scroll-ways" ? 0.004 : 0.003), ...(/^(cloth|weed|lotus)/.test(name) ? { wind: true } : {}) }),
  });
  const done = writePack(`${OUT}/${id}.spk`, meshes, instances);
  write(`${OUT}/${id}.meta.json`, JSON.stringify({ range: RANGE[stop], first: false }));
  bytes += done.bytes;
  if (process.env.TOP) console.log(meshes.map((m) => [m.name, m.lods[0].tris]).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([n, t]) => `${n} ${t}`).join(", "));
  const placed = instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0);
  const own = meshes.reduce((s, m) => s + m.lods[0].tris, 0);
  console.log(`${id}: ${Math.round(before / 1000)}k -> ${Math.round(after / 1000)}k; ${meshes.length} meshes, ${instances.length} parts, ${Math.round(own / 1000)}k triangles of its own, ${Math.round(placed / 1000)}k placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
}
console.log(`${(bytes / 1e6).toFixed(2)} MB`);
const CANDELA = 150;
const lamps = fs.readdirSync(SRC).filter((f) => /^lamps\..*\.json$/.test(f)).sort().flatMap((f) => JSON.parse(fs.readFileSync(`${SRC}/${f}`, "utf8")));
write(`${OUT}/lamps-${stop}.json`, JSON.stringify(lamps.filter((l) => l.power > 0).map(({ position, power, reach, size, warm = 1, color }) => ({ position, color: (color ?? [1, 0.45 * warm, 0.16 * warm * warm]).map((c) => Math.round(power * CANDELA * c)), reach, size, flicker: 0.05 }))));
console.log(lamps.length, "lamps");
execFileSync(process.execPath, ["scripts/stage/build-scene.mjs", OUT], { stdio: "inherit" });
