// Packs what arena.py and summit.py brought back and rebuilds the scene's index. From client/:
//
//   node ../blender/xianxia-sect/stage/arena/pack.mjs [arena] [summit] [--only arena-banners]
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
const cloth = /\.(cloth|sewn|strip|streamer|ribbon|tassel|blindcord)/;
/** Change of shape, in metres, that nobody can see from the flight. */
const finest = { "arena-ground": 0.010, "arena-sword": 0.013, "arena-banners": 0.01, "arena-judges": 0.012, "arena-bridge": 0.012, "summit-tiers": 0.01, "summit-pavilion": 0.008, "summit-arch": 0.01, "summit-crag": 0.008 };
const keep = /\.(cloth|sewn|strip|streamer|ribbon|tile|pan|disc|drip|run|link|floor|scars|ladder)/;

function lighten(m, error) {
  const n = m.positions.length / 3;
  if (m.indices.length < 240 || keep.test(m.name) || /^(tile|pan|disc|drip)\d/.test(m.name)) return m;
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

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
const stops = args.filter((a) => a === "arena" || a === "summit");
for (const stop of stops.length ? stops : ["arena", "summit"]) {
  const SRC = `../blender/xianxia-sect/stage/out/${stop}`;
  if (!fs.existsSync(SRC)) continue;
  let [bytes, placed, own, parts] = [0, 0, 0, 0];
  for (const f of fs.readdirSync(SRC).filter((f) => f.startsWith(`${stop}-`) && f.endsWith(".json")).sort()) {
    const name = f.replace(".json", "");
    if (only && !only.includes(name)) continue;
    const raw = readRaw(`${SRC}/${f}`);
    raw.meshes = raw.meshes.map((m) => lighten(m, finest[name] ?? 0.01));
    const { meshes, instances } = rawToMeshes(raw, { levels: 5, edge: 0.9, mesh: (n) => (cloth.test(n) ? { wind: true, twoSided: true } : {}) });
    // A cloth and what is sewn on it move as one, so they need the same phase: it comes from their place, which they share.
    const done = writePack(`${OUT}/${name}.spk`, meshes, instances);
    const tris = instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0);
    const mine = meshes.reduce((s, m) => s + m.lods[0].tris, 0);
    bytes += done.bytes;
    placed += tris;
    own += mine;
    parts += instances.length;
    console.log(`${name}: ${meshes.length} meshes (${Math.round(mine / 1000)}k), ${instances.length} parts, ${Math.round(tris / 1000)}k placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
  }
  console.log(`${stop}: ${(bytes / 1e6).toFixed(2)} MB, ${Math.round(own / 1000)}k own triangles, ${Math.round(placed / 1000)}k placed, ${parts} parts`);
  const lamps = `${SRC}/lamps.json`;
  if (fs.existsSync(lamps)) {
    const list = JSON.parse(fs.readFileSync(lamps, "utf8"));
    const warm = [6.2, 2.7, 0.92];
    const lit = list.map((l) => ({ position: l.position, color: (l.color ?? warm).map((c) => Number((c * l.power).toFixed(1))), reach: l.reach, size: l.size ?? 0.2, flicker: l.flicker ?? 0.06 }));
    fs.writeFileSync(`${OUT}/lamps-${stop}.json`, `${JSON.stringify(lit)}\n`);
    console.log(stop, lit.length, "lamps");
  }
  if (fs.existsSync(`${SRC}/meta-patch.json`)) {
    fs.mkdirSync(`out/stops/${stop}`, { recursive: true });
    fs.copyFileSync(`${SRC}/meta-patch.json`, `out/stops/${stop}/meta-patch.json`);
  }
}
execFileSync(process.execPath, ["scripts/stage/build-scene.mjs", OUT], { stdio: "inherit" });
