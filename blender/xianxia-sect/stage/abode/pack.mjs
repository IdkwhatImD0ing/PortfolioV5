// Packs what build.py brought back, writes the abode's lamps and rebuilds the scene's index. From client/:
//
//   node ../blender/xianxia-sect/stage/abode/pack.mjs [cave balcony garden ways]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const lib = (f) => import(pathToFileURL(path.resolve("scripts/stage", f)).href);
const { readRaw, rawToMeshes } = await lib("raw.mjs");
const { writePack } = await lib("pack-lib.mjs");
const { buildMesh, IDENTITY, INSTANCE } = await lib("pack-lib.mjs");
const { stopOf } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const { MeshoptSimplifier } = await import(pathToFileURL(path.resolve("node_modules/meshoptimizer/index.js")).href);
await MeshoptSimplifier.ready;

const OUT = "public/sect/stage";
const SRC = "../blender/xianxia-sect/stage/out/abode";
const all = ["cave", "balcony", "garden", "ways"];
const want = process.argv.slice(2).filter((n) => all.includes(n));
/** Largest change of shape in metres that nobody can see from the flight. */
const finest = { cave: 0.012, balcony: 0.0095, garden: 0.0075, ways: 0.013 };
/** Some can lose more, some less. */
const rules = [[/crane|\.fly/, 0.0025], [/letters/, 0.02], [/carry|room$/, 0.03], [/shelf|kioskbase|landing|stonelantern|lantern\d$|scaffold|cresset/, 0.022], [/flags|joists|slab|silk|lantern\d?$|blind|fence/, 0.014], [/teatimber/, 0.012]];
const keep = /^(tile|cloth|streamer)/;

function lighten(m, error) {
  const n = m.positions.length / 3;
  if (m.indices.length < 240 || keep.test(m.name)) return m;
  const attrs = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) attrs[i * 9 + k] = m.normals[i * 3 + k];
    for (const [k, c] of [[3, 0], [4, 2], [5, 3]]) attrs[i * 9 + k] = m.masks[i * 4 + c] / 255;
    for (let k = 0; k < 3; k++) attrs[i * 9 + 6 + k] = m.tint[i * 4 + k] / 255;
  }
  const w = error * 5;
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(m.indices, m.positions, 3, attrs, 9, [w, w, w, w, w * 0.6, w * 0.6, w * 2, w * 2, w * 2], new Uint8Array(n), 0, error, ["ErrorAbsolute"]);
  const [map, used] = MeshoptSimplifier.compactMesh(idx);
  const take = (a, k) => {
    const out = new a.constructor(used * k);
    for (let i = 0; i < n; i++) if (map[i] !== 0xffffffff) for (let c = 0; c < k; c++) out[map[i] * k + c] = a[i * k + c];
    return out;
  };
  return { ...m, positions: take(m.positions, 3), normals: take(m.normals, 3), uvs: take(m.uvs, 2), masks: take(m.masks, 4), tint: take(m.tint, 4), materials: take(m.materials, 1), indices: idx };
}

/**
 * The evening of the abode: a mountain that is never drawn, 520 m away towards the setting sun, like the forge's
 * (rock/range.mjs, "ghost"). Its shadow climbs the pedestal, the garden and the cliff while the flight comes nearer. At
 * the hold only the cliff's head is still red, and a gap in the crest lets the last ray fall on the four letters.
 *
 * FAR = [compass turn of the sun at the hold, its height there, distance]; the crest is given as the edge of light it
 * draws on the cliff at that moment: [metres to the left of the garden's middle, height over the garden].
 */
const FAR = [-146, 1.5, 520];
const CREST = [[-190, -70], [-120, 6], [-70, 24], [-52, 27], [-40, 33], [-28, 40.5], [-18.5, 38], [-10, 41], [-4, 38.5], [5, 40.5], [12, 35], [16.5, 25], [20, 17.5], [24.5, 16.5], [28.4, 20], [32, 28], [38, 33.5], [49, 34], [62, 27], [80, 4], [108, -70]];
function shade() {
  const [cx, y0, cz] = stopOf("abode").at;
  const a = (FAR[0] * Math.PI) / 180;
  const to = [Math.sin(a), -Math.cos(a)];
  const left = [Math.cos(a), Math.sin(a)];
  const rise = (FAR[2] + 28) * Math.tan((FAR[1] * Math.PI) / 180);
  const P = [], I = [];
  const line = (u) => {
    let k = 1;
    while (k < CREST.length - 1 && CREST[k][0] < u) k++;
    const [p, q] = [CREST[k - 1], CREST[k]];
    return p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0]);
  };
  const roll = (q) => { const v = Math.sin(q * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };
  const rough = (x) => { const i = Math.floor(x), f = x - i; return roll(i) * (1 - f) + roll(i + 1) * f - 0.5; };
  const n = 190;
  for (let i = 0; i <= n; i++) {
    const u = CREST[0][0] + ((CREST[CREST.length - 1][0] - CREST[0][0]) * i) / n;
    const top = y0 + rise + line(u) + 3.4 * rough(u * 0.23) + 1.8 * rough(u * 0.55 + 9) + 0.9 * rough(u * 1.3 + 4);
    for (const [r, y] of [[FAR[2], top], [FAR[2] + 5, top], [FAR[2] + 5, y0 - 190], [FAR[2], y0 - 190]]) P.push(cx + to[0] * r + left[0] * u, y, cz + to[1] * r + left[1] * u);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const [p, q, r, t] = [i * 4 + k, i * 4 + ((k + 1) % 4), (i + 1) * 4 + ((k + 1) % 4), (i + 1) * 4 + k];
    I.push(p, q, r, p, r, t, p, r, q, p, t, r);
  }
  const m = { name: "abode.shade", positions: Float32Array.from(P), normals: Float32Array.from(P, (_, i) => (i % 3 === 1 ? 1 : 0)), materials: 0, indices: Uint32Array.from(I) };
  return buildMesh(m, { levels: 1 });
}

/** Fewer steps than the file could hold: nobody sees the difference from here, and it packs a quarter smaller. */
function calm(m) {
  for (let i = 0; i < m.normals.length; i++) m.normals[i] = Math.round(m.normals[i] * 60) / 60;
  for (let i = 0; i < m.tint.length; i++) if (i % 4 < 3) m.tint[i] = Math.min(255, Math.round((m.tint[i] - 128) / 8) * 8 + 128);
  return m;
}

let bytes = 0;
for (const name of want.length ? want : all) {
  if (!fs.existsSync(`${SRC}/raw/abode-${name}.json`)) continue;
  const raw = readRaw(`${SRC}/raw/abode-${name}.json`);
  const before = raw.meshes.reduce((s, m) => s + m.indices.length / 3, 0);
  // The birds are small and seen against the light: their outline keeps its curves.
  raw.meshes = raw.meshes.map((m) => lighten(m, (rules.find(([r]) => r.test(m.name)) ?? [0, finest[name]])[1]));
  raw.meshes.forEach(calm);
  const { meshes, instances } = rawToMeshes(raw, { levels: 5, edge: 0.7, mesh: (n) => (/^tile/.test(n) ? {} : { step: 1 / 512 }) });
  if (name === "cave") {
    meshes.push(shade());
    instances.push({ mesh: meshes.length - 1, matrix: IDENTITY, flags: INSTANCE.castShadow | INSTANCE.shadowOnly, range: [1150, 1470], name: "abode.shade" });
  }
  const done = writePack(`${OUT}/abode-${name}.spk`, meshes, instances);
  fs.writeFileSync(`${OUT}/abode-${name}.meta.json`, JSON.stringify({ range: [1120, 65535], first: false }));
  bytes += done.bytes;
  const uniq = meshes.reduce((s, m) => s + m.lods[0].tris, 0);
  const tris = instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0);
  console.log(`abode-${name}: ${meshes.length} meshes, ${Math.round(uniq / 1000)}k triangles once (${Math.round(before / 1000)}k before), ${instances.length} parts, ${Math.round(tris / 1000)}k placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
}
const lamps = all.flatMap((n) => (fs.existsSync(`${SRC}/lamps-${n}.json`) ? JSON.parse(fs.readFileSync(`${SRC}/lamps-${n}.json`, "utf8")) : []));
fs.writeFileSync(`${OUT}/lamps-abode.json`, `${JSON.stringify(lamps)}\n`);
console.log(`${(bytes / 1e6).toFixed(2)} MB written, ${lamps.length} lamps`);
execFileSync(process.execPath, ["scripts/stage/build-scene.mjs", OUT], { stdio: "inherit" });
