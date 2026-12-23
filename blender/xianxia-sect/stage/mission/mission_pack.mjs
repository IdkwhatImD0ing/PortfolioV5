// Packs what mission_export.py brought back, writes the lamps and rebuilds the scene's index. From client/:
//
//   node ../blender/xianxia-sect/stage/mission/mission_pack.mjs [--list]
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
const SRC = "../blender/xianxia-sect/stage/out/mission";
const all = ["hall", "wall", "towers", "plaza", "stair"].filter((p) => fs.existsSync(`${SRC}/raw/mission-${p}.json`));
/** One pack for what stands on the mountain, so that its roofs, brackets and rails share their pieces; one for the way out. */
const PACKS = { site: ["hall", "wall", "towers", "plaza"], stair: ["stair"] };
/** Largest change of shape, in metres, that stays under half a pixel from the nearest point of the flight. */
const finest = (name) =>
  /^(role|star\d|slip|bell\.bell)/.test(name) ? 0.008
  : /^(wall\.(plaque|lantern)|plaza|candles|umbrella|bench|cart|jar)/.test(name) ? 0.011
  : /^(wall|wing|dg\.wall|drumstone|rail|stonelantern|burner|rack)/.test(name) ? 0.015
  : /^(tower|way|terr\.(side|front)|gal|sidegate)/.test(name) ? 0.03
  : 0.022;
const edge = { site: 2.4, stair: 3 };
const keep = /^(tile|cloth|slip|weed|tuft)/;

function lighten(m, error) {
  const n = m.positions.length / 3;
  if (m.indices.length < 900 || keep.test(m.name)) return m;
  const attrs = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) attrs[i * 6 + k] = m.normals[i * 3 + k];
    for (const [k, c] of [[3, 0], [4, 1], [5, 2]]) attrs[i * 6 + k] = m.masks[i * 4 + c] / 255;
  }
  const w = error * 6;
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(m.indices, m.positions, 3, attrs, 6, [w, w, w, w, w * 0.5, w * 0.5], new Uint8Array(n), 0, error, ["ErrorAbsolute"]);
  const [map, used] = MeshoptSimplifier.compactMesh(idx);
  const take = (a, k) => {
    const out = new a.constructor(used * k);
    for (let i = 0; i < n; i++) if (map[i] !== 0xffffffff) for (let c = 0; c < k; c++) out[map[i] * k + c] = a[i * k + c];
    return out;
  };
  return { ...m, positions: take(m.positions, 3), normals: take(m.normals, 3), uvs: take(m.uvs, 2), masks: take(m.masks, 4), tint: take(m.tint, 4), materials: take(m.materials, 1), indices: idx };
}

/** Open air in sixteen steps, growth in eight: the page's own noise hides the rest, and it packs far smaller. */
function coarse(m) {
  if (/^slip/.test(m.name)) return m;
  for (let i = 0; i < m.masks.length; i += 4) {
    m.masks[i] = Math.round(m.masks[i] / 17) * 17;
    m.masks[i + 2] = Math.round(Math.round(m.masks[i + 2] / 36.43) * 36.43);
    if (m.tint[i + 3] >= 126) m.masks[i + 3] = Math.round(Math.round(m.masks[i + 3] / 36.43) * 36.43);
  }
  return m;
}

const shape = (m) => {
  let h = m.indices.length;
  for (let i = 0; i < m.positions.length; i += 7) h = (Math.imul(h, 31) + Math.round(m.positions[i] * 200)) | 0;
  return `${m.positions.length}:${h}`;
};

let bytes = 0;
for (const [pack, parts] of Object.entries(PACKS)) {
  const raw = { meshes: [], instances: [] };
  const seen = new Map();
  for (const part of parts.filter((p) => all.includes(p))) {
    const r = readRaw(`${SRC}/raw/mission-${part}.json`);
    // The same piece from two of the scripts is kept once.
    const to = r.meshes.map((m) => {
      const key = shape(m);
      if (!seen.has(key)) {
        seen.set(key, raw.meshes.length);
        raw.meshes.push(coarse(lighten(m, finest(m.name))));
      }
      return seen.get(key);
    });
    raw.instances.push(...r.instances.map((i) => ({ ...i, mesh: to[i.mesh] })));
  }
  const size = new Map(
    raw.meshes.map((m) => {
      const lo = [Infinity, Infinity, Infinity];
      const hi = [-Infinity, -Infinity, -Infinity];
      m.positions.forEach((v, i) => {
        lo[i % 3] = Math.min(lo[i % 3], v);
        hi[i % 3] = Math.max(hi[i % 3], v);
      });
      return [m.name, Math.max(...hi.map((v, k) => v - lo[k]))];
    }),
  );
  const { meshes, instances } = rawToMeshes(raw, {
    levels: 4,
    edge: edge[pack],
    mesh: (name) => ({
      step: Math.max(size.get(name) / 65500, size.get(name) < 1.2 ? 0.001 : 0.004),
      ratio: 0.2,
      ...(/^(cloth|slip)/.test(name) ? { wind: true, twoSided: true } : {}),
    }),
  });
  const file = `${OUT}/mission-${pack}.spk`;
  const done = writePack(`${file}.part`, meshes, instances);
  fs.writeFileSync(`${OUT}/mission-${pack}.meta.json`, '{"first":false}\n');
  fs.renameSync(`${file}.part`, file);
  bytes += done.bytes;
  const tris = instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0);
  const own = meshes.reduce((s, m) => s + m.lods[0].tris, 0);
  console.log(`mission-${pack}: ${meshes.length} meshes, ${instances.length} instances, ${Math.round(own / 1000)}k triangles of its own, ${Math.round(tris / 1000)}k placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
  if (process.argv.includes("--list")) console.log(meshes.map((m) => [m.lods[0].tris, m.name]).sort((a, b) => b[0] - a[0]).slice(0, 60).map((x) => x.join(" ")).join(" | "));
}
for (const old of ["hall", "wall", "towers", "plaza"]) for (const f of [`mission-${old}.spk`, `mission-${old}.meta.json`]) fs.rmSync(`${OUT}/${f}`, { force: true });
console.log(`${(bytes / 1e6).toFixed(2)} MB`);

const CANDELA = 150;
const lamps = all.flatMap((p) => (fs.existsSync(`${SRC}/lamps.${p}.json`) ? JSON.parse(fs.readFileSync(`${SRC}/lamps.${p}.json`, "utf8")) : []));
const lit = lamps.filter((l) => l.power > 0).map(({ position, power, reach, size, warm = 1, flicker = 0.05, color }) => ({ position, color: (color ?? [1, 0.45 * warm, 0.16 * warm * warm]).map((c) => Math.round(power * CANDELA * c)), reach, size, flicker }));
fs.writeFileSync(`${OUT}/lamps-mission.json`, `${JSON.stringify(lit)}\n`);
console.log(lit.length, "lamps");
execFileSync(process.execPath, ["scripts/stage/build-scene.mjs", OUT], { stdio: "inherit" });
