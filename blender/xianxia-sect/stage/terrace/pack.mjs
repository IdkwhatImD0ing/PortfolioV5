// Packs what terrace.py and bridge.py brought back, writes their lamps and rebuilds the scene's index. From client/:
//
//   node ../blender/xianxia-sect/stage/terrace/pack.mjs [bridge-arches bridge-rest terrace-site terrace-mirror]
//
// Without names it packs all four.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const lib = (f) => import(pathToFileURL(path.resolve("scripts/stage", f)).href);
const { readRaw, rawToMeshes } = await lib("raw.mjs");
const { writePack } = await lib("pack-lib.mjs");
const { MeshoptSimplifier } = await import(pathToFileURL(path.resolve("node_modules/meshoptimizer/index.js")).href);
await MeshoptSimplifier.ready;

const OUT = "public/sect/stage";
const SRC = "../blender/xianxia-sect/stage/out/terrace";
const all = ["bridge-arches", "bridge-rest", "terrace-site", "terrace-mirror"];
const want = process.argv.slice(2).filter((n) => all.includes(n));
/**
 * Largest change of shape, in metres, that stays under half a pixel from the nearest point of the flight: the bridge
 * and the terrace are passed at 20 metres and more.
 */
const finest = { "bridge-arches": 0.004, "bridge-rest": 0.006, "terrace-site": 0.007, "terrace-mirror": 0.006 };
const cloth = /^(streamer|strip)/;

/** Takes out the triangles nobody can get close enough to see. */
function lighten(m, error) {
  const n = m.positions.length / 3;
  if (m.indices.length < 240 || cloth.test(m.name) || /^(creeper|weed|fern|root|terrace\.creep|tile|pan|flute|pavilion\.board|(bridge|terrace)\.(tread|slab|gap|kerb|hood|plank))/.test(m.name)) return m;
  const attrs = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) attrs[i * 6 + k] = m.normals[i * 3 + k];
    for (const [k, c] of [[3, 0], [4, 2], [5, 3]]) attrs[i * 6 + k] = m.masks[i * 4 + c] / 255;
  }
  const w = error * 5;
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(m.indices, m.positions, 3, attrs, 6, [w, w, w, w, w * 0.6, w * 0.6], new Uint8Array(n), 0, error, ["ErrorAbsolute"]);
  const [map, used] = MeshoptSimplifier.compactMesh(idx);
  const take = (a, k) => {
    const out = new a.constructor(used * k);
    for (let i = 0; i < n; i++) if (map[i] !== 0xffffffff) for (let c = 0; c < k; c++) out[map[i] * k + c] = a[i * k + c];
    return out;
  };
  return { ...m, positions: take(m.positions, 3), normals: take(m.normals, 3), uvs: take(m.uvs, 2), masks: take(m.masks, 4), tint: take(m.tint, 4), materials: take(m.materials, 1), indices: idx };
}

let bytes = 0;
for (const name of want.length ? want : all) {
  const raw = readRaw(`${SRC}/${name}.json`);
  raw.meshes = raw.meshes.map((m) => lighten(m, finest[name]));
  const { meshes, instances } = rawToMeshes(raw, { levels: 5, edge: name === "terrace-site" ? 0.8 : 0.7, mesh: (n) => (cloth.test(n) ? { wind: true } : {}) });
  const done = writePack(`${OUT}/${name}.spk`, meshes, instances);
  bytes += done.bytes;
  const tris = instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0);
  console.log(`${name}: ${meshes.length} meshes, ${instances.length} instances, ${Math.round(tris / 1000)}k triangles placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
}
console.log(`${(bytes / 1e6).toFixed(2)} MB together`);

const lamps = ["bridge", "terrace"].flatMap((n) => (fs.existsSync(`${SRC}/${n}-lamps.json`) ? JSON.parse(fs.readFileSync(`${SRC}/${n}-lamps.json`, "utf8")).lamps : []));
const lit = lamps.map((l) => ({ position: l.position, color: [6.2, 2.7, 0.92].map((c) => Number((c * l.power).toFixed(1))), reach: l.reach, size: l.size ?? 0.2, flicker: l.flicker ?? 0.06 }));
fs.writeFileSync(`${OUT}/lamps-terrace.json`, `${JSON.stringify(lit)}\n`);
console.log(lit.length, "lamps");
execFileSync(process.execPath, ["scripts/stage/build-scene.mjs", OUT], { stdio: "inherit" });
