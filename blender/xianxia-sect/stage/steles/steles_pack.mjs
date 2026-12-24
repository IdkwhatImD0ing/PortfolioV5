// Packs the stele forest or the formation out of what Blender wrote. On the rented machine, from client/:
//
//   MSYS_NO_PATHCONV=1 node scripts/stage/box.mjs node /root/stage/steles/steles_pack.mjs steles [pack names]
//
// then here: node scripts/stage/build-scene.mjs public/sect/stage
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const lib = (f) => import(pathToFileURL(path.resolve("scripts/stage", f)).href);
const { readRaw, rawToMeshes } = await lib("raw.mjs");
const { writePack } = await lib("pack-lib.mjs");
const { MeshoptSimplifier } = await import(pathToFileURL(path.resolve("node_modules/meshoptimizer/index.js")).href);
await MeshoptSimplifier.ready;

const [stop, ...names] = process.argv.slice(2);
const OUT = "public/sect/stage";
const here = `../blender/xianxia-sect/stage/out/${stop}`;
const SRC = fs.existsSync(`/root/stage/out/${stop}`) ? `/root/stage/out/${stop}` : here;
const all = fs.readdirSync(SRC).filter((f) => f.startsWith(`${stop}-`) && f.endsWith(".bin")).map((f) => f.slice(0, -4));
/** Largest change of shape in metres that nobody can see from the flight, by the kind of thing. */
const FINE = [
  [/^steles\.(slab|master$)/, 0.0035], [/^steles\.(turtle|crown|mastercrown|masterturtle)/, 0.006], [/^steles\.(quepanel|que)/, 0.010], [/^steles\.way/, 0.014],
  [/^formation\.(floor|chant|trigram|channel|band)/, 0.004], [/^formation\.(arm|ring)/, 0.006], [/^formation\.(dragon|relief|column)/, 0.010],
];
const keep = /(tile|pan|disc|drip|drift|litter|earth|paving|terrace|floor|waypaving|cloth)/;
const cloth = /(formation\.cloth)/;

function lighten(m, error) {
  const n = m.positions.length / 3;
  if (m.indices.length < 240 || keep.test(m.name)) return m;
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
/** Normals in steps of half a degree: the surfaces' own grain hides it, and they pack far smaller. */
function calm(m) {
  const N = m.normals;
  const S = 255;
  for (let i = 0; i < N.length; i += 3) {
    const s = Math.abs(N[i]) + Math.abs(N[i + 1]) + Math.abs(N[i + 2]) || 1;
    let [u, v] = [N[i] / s, N[i + 1] / s];
    if (N[i + 2] <= 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
    [u, v] = [(Math.round((u * 0.5 + 0.5) * S) / S) * 2 - 1, (Math.round((v * 0.5 + 0.5) * S) / S) * 2 - 1];
    const z = 1 - Math.abs(u) - Math.abs(v);
    if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
    const l = Math.hypot(u, v, z) || 1;
    N[i] = u / l;
    N[i + 1] = v / l;
    N[i + 2] = z / l;
  }
  return m;
}
/** Fewer steps in the soft masks pack smaller; the page's own noise hides them. */
function coarse(m) {
  for (let i = 0; i < m.masks.length; i += 4) {
    m.masks[i] = Math.round(m.masks[i] / 17) * 17;
    m.masks[i + 2] = Math.round(Math.round(m.masks[i + 2] / 36.43) * 36.43);
    if (m.tint[i + 3] >= 126) m.masks[i + 3] = Math.round(Math.round(m.masks[i + 3] / 36.43) * 36.43);
  }
  return m;
}

let bytes = 0;
let own = 0;
for (const name of names.length ? names : all) {
  const raw = readRaw(`${SRC}/${name}.json`);
  raw.meshes = raw.meshes.map((m) => calm(coarse(lighten(m, (FINE.find(([re]) => re.test(m.name)) ?? [0, 0.008])[1]))));
  const size = new Map(raw.meshes.map((m) => {
    let r = 0;
    for (let i = 0; i < m.positions.length; i++) r = Math.max(r, Math.abs(m.positions[i]));
    return [m.name, r * 2];
  }));
  const { meshes, instances } = rawToMeshes(raw, {
    levels: 4, lit: false,
    mesh: (n) => ({ ratio: 0.2, step: Math.max(size.get(n) / 65000, size.get(n) < 1.5 ? 0.0008 : 0.0024), ...(cloth.test(n) ? { wind: true } : {}) }),
  });
  const done = writePack(`${OUT}/${name}.spk`, meshes, instances);
  // From the stop before it on to the end: whoever turns round at the summit sees it below.
  fs.writeFileSync(`${OUT}/${name}.meta.json`, `${JSON.stringify({ range: stop === "steles" ? [640, 1729] : [940, 1729], first: false })}\n`);
  bytes += done.bytes;
  const mine = meshes.reduce((s, m) => s + m.lods[0].tris, 0);
  own += mine;
  console.log(`${name}: ${meshes.length} meshes, ${instances.length} parts, ${Math.round(mine / 1000)}k triangles of its own, ${Math.round(instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0) / 1000)}k placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
  if (process.env.SIZES) console.log(meshes.map((m) => [m.lods[0].tris, m.name]).sort((a, b) => b[0] - a[0]).slice(0, 25).join(" "));
}
console.log(`${stop}: ${(bytes / 1e6).toFixed(2)} MB, ${Math.round(own / 1000)}k triangles`);
const lamps = `${SRC}/lamps.json`;
if (fs.existsSync(lamps)) fs.writeFileSync(`${OUT}/lamps-${stop}.json`, `${JSON.stringify(JSON.parse(fs.readFileSync(lamps, "utf8")))}\n`);
