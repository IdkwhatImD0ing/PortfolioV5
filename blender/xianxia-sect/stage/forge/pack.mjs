// Packs what forge/export.py brought back, writes the forge's lamps and rebuilds the scene's index. From client/:
//
//   node ../blender/xianxia-sect/stage/forge/pack.mjs [ding relics hall court way] [--list] [--no-index]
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
const SRC = "../blender/xianxia-sect/stage/out/forge";
const all = ["ding", "relics", "hall", "court", "way"];
const want = process.argv.slice(2).filter((n) => all.includes(n));
/** Largest change of shape, in metres, that nobody sees: relics are read at 25 m, the hall is never nearer than 40. */
const finest = { ding: 0.022, relics: 0.012, hall: 0.045, court: 0.042, way: 0.042 };
/** Pieces with a finer or coarser limit of their own. */
const own = [[/^ding\.belly/, 0.013], [/^(bell|disc|disc\.crest|slips|bowl\.chars|bell\.text)$/, 0.008], [/plaque/, 0.022], [/^chimney\.wall/, 0.05]];
const edge = { ding: 1.6, relics: 0.6, hall: 2.4, court: 2.8, way: 2.8 };
const keep = /^(weed|cloth|run|eave|rafter|cap|melt|pour)/;

/** Takes out the triangles nobody can get close enough to see. */
function lighten(m, error) {
  const n = m.positions.length / 3;
  if (m.indices.length < 240 || keep.test(m.name)) return m;
  const attrs = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) attrs[i * 9 + k] = m.normals[i * 3 + k];
    for (let k = 0; k < 3; k++) attrs[i * 9 + 3 + k] = m.masks[i * 4 + k] / 255;
    for (let k = 0; k < 3; k++) attrs[i * 9 + 6 + k] = m.tint[i * 4 + k] / 255;
  }
  const w = error * 3.2;
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(m.indices, m.positions, 3, attrs, 9, [w, w, w, w * 0.8, w * 0.3, w * 0.3, w * 0.6, w * 0.6, w * 0.6], new Uint8Array(n), 0, error, ["ErrorAbsolute"]);
  const [map, used] = MeshoptSimplifier.compactMesh(idx);
  const take = (a, k) => {
    const out = new a.constructor(used * k);
    for (let i = 0; i < n; i++) if (map[i] !== 0xffffffff) for (let c = 0; c < k; c++) out[map[i] * k + c] = a[i * k + c];
    return out;
  };
  return { ...m, positions: take(m.positions, 3), normals: take(m.normals, 3), uvs: take(m.uvs, 2), masks: take(m.masks, 4), tint: take(m.tint, 4), materials: take(m.materials, 1), indices: idx };
}

/** Open air in sixteen steps, growth and wet in eight: the page's own noise hides the rest, and it packs far smaller. */
function coarse(m) {
  for (let i = 0; i < m.masks.length; i += 4) {
    m.masks[i] = Math.round(m.masks[i] / 17) * 17;
    m.masks[i + 2] = Math.round(Math.round(m.masks[i + 2] / 36.43) * 36.43);
    // Tones in steps of a sixteenth of the plain colour.
    for (let k = 0; k < 3; k++) m.tint[i + k] = Math.min(255, Math.round(m.tint[i + k] / 8) * 8);
    if (m.tint[i + 3] >= 126) m.masks[i + 3] = Math.round(Math.round(m.masks[i + 3] / 36.43) * 36.43);
  }
  return m;
}

/** Everything that stands goes into one pack, so its buildings share their tiles, beasts and tools. */
const packs = { ding: ["ding"], relics: ["relics"], site: ["hall", "court", "way"] };
const shared = /^(run|eave|cap|rafter|ridge|weed|bell|beast|chiwen|anvil|bellows|rack|basket|trough|jar)/;

let bytes = 0;
const table = [];
for (const [pack, parts] of Object.entries(packs)) {
  if (want.length && !parts.some((p) => want.includes(p))) continue;
  const all_ = { meshes: [], instances: [] };
  const seen = new Map();
  let before = 0;
  const coarseness = new Map();
  for (const part of parts) {
    if (!fs.existsSync(`${SRC}/raw/forge-${part}.json`)) throw new Error(`${part} has not been built`);
    const raw = readRaw(`${SRC}/raw/forge-${part}.json`);
    before += raw.meshes.reduce((t, m) => t + m.indices.length / 3, 0);
    const at = raw.meshes.map((m) => {
      const base = m.name.replace(/\.\d{3}$/, "");
      const key = shared.test(base) ? base : `${part}/${m.name}`;
      if (!seen.has(key)) {
        seen.set(key, all_.meshes.length);
        const light = coarse(lighten(m, own.find(([r]) => r.test(m.name))?.[1] ?? finest[part]));
        const lo = [Infinity, Infinity, Infinity];
        const hi = [-Infinity, -Infinity, -Infinity];
        light.positions.forEach((v, i) => {
          lo[i % 3] = Math.min(lo[i % 3], v);
          hi[i % 3] = Math.max(hi[i % 3], v);
        });
        const size = Math.max(...hi.map((v, k) => v - lo[k]));
        light.name = part === parts[0] ? m.name : `${part}.${m.name}`;
        if (/^cloth/.test(m.name)) light.name = `cloth.${light.name}`;
        coarseness.set(light.name, Math.max(size / 65500, size < 1.2 ? 0.0012 : part === "relics" ? 0.0025 : 0.004));
        all_.meshes.push(light);
      }
      return seen.get(key);
    });
    all_.instances.push(...raw.instances.map((i) => ({ ...i, mesh: at[i.mesh] })));
  }
  const { meshes, instances } = rawToMeshes(all_, {
    levels: 3,
    edge: edge[parts[0]],
    mesh: (name) => ({ step: coarseness.get(name), ratio: 0.18, ...(/^(brush\.(text|new|scroll)|slips\.(text|glow))/.test(name) ? { levels: 1 } : {}), ...(/^cloth/.test(name) ? { wind: true } : {}) }),
  });
  const done = writePack(`${OUT}/forge-${pack}.spk`, meshes, instances);
  bytes += done.bytes;
  const mine = meshes.reduce((s, m) => s + m.lods[0].tris, 0);
  if (process.argv.includes("--list")) {
    const names = new Map();
    for (const x of instances) names.set(x.mesh, x.name.split(".").slice(0, 2).join("."));
    const by = {};
    meshes.forEach((m, i) => ((by[names.get(i)] ??= [0, 0]), (by[names.get(i)][0] += m.lods[0].tris), by[names.get(i)][1]++));
    console.log(`  ${Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).slice(0, 26).map(([n, [t, k]]) => `${n} ${t}${k > 1 ? `/${k}` : ""}`).join(" · ")}`);
  }
  const tris = instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0);
  table.push(`forge-${pack}: ${meshes.length} meshes, ${instances.length} parts, ${Math.round(before / 1000)}k -> ${Math.round(mine / 1000)}k triangles of its own, ${Math.round(tris / 1000)}k placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
}
console.log(table.join("\n"));
console.log(`${(bytes / 1e6).toFixed(2)} MB`);

const CANDELA = 150;
const parts = all.filter((n) => fs.existsSync(`${SRC}/lamps.${n}.json`)).map((n) => JSON.parse(fs.readFileSync(`${SRC}/lamps.${n}.json`, "utf8")));
const lamps = parts.flatMap((p) => p.lamps);
fs.writeFileSync(
  `${OUT}/lamps-forge.json`,
  // A flame that is short of air burns redder: warm below 1.
  JSON.stringify(lamps.map(({ position, power, reach, size, warm = 1, flicker = 0.05 }) => ({ position, color: [1, 0.45 * warm, 0.16 * warm * warm].map((c) => Math.round(power * CANDELA * c)), reach, size, flicker }))) + "\n",
);
// Where fires and smoke belong, for whoever draws them.
fs.mkdirSync("out/stops/forge", { recursive: true });
fs.writeFileSync("out/stops/forge/fires.json", JSON.stringify(parts.flatMap((p) => p.fires), null, 1) + "\n");
console.log(lamps.length, "lamps");
if (!process.argv.includes("--no-index")) execFileSync(process.execPath, ["scripts/stage/build-scene.mjs", OUT], { stdio: "inherit" });
