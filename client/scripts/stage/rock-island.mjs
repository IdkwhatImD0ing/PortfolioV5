// Makes the Ice-Fire Island 冰火島 and writes public/sect/stage/rock-range-icefire.spk.
//
//   node scripts/stage/rock-island.mjs [--land] [--paint] [--textures] [--error 1] [--out DIR]
//
//   --land      grow the mountain anew (scripts/stage/island/land.py: beds, rain, slides, flows, ice), then its picture;
//               needed once on every machine, what it makes stays there
//   --paint     only take its picture anew
//   --textures  put the pictures into the layers island_left and island_right (textures.py)
//   --error N   how far the thinned surface may move, times the usual
//
// The mountain is one height map, 2048 x 2048 cells of 22 cm. The mesh is a net over it, thinned where it is flat, far
// away or under the cloud, and cut into pieces. The two pictures carry all colour and every slope finer than the net.
// It floats: outside the rim (island/rim.py) the land is gone, and what hangs below is made by island/under.mjs.
import "./box.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { MeshoptSimplifier } from "meshoptimizer";
import { IDENTITY, INSTANCE, buildMesh, placement, writePack } from "./pack-lib.mjs";

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
const has = (n) => process.argv.includes(`--${n}`);
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
const OUT = arg("out", "public/sect/stage");
const WORK = "node_modules/.island";
const t0 = Date.now();
const say = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`, ...x);
const run = (...a) => execFileSync("python3", a, { stdio: "inherit" });
if (has("land")) run("scripts/stage/island/land.py");
else if (has("paint")) run("scripts/stage/island/land.py", "--only", "paint");
if (!fs.existsSync(`${WORK}/land.f32`)) throw new Error("no land on this machine yet: run with --land");
run("scripts/stage/island/rim.py");
if (has("land") || has("paint") || has("textures")) run("scripts/stage/textures.py", "island_left", "island_right");

const load = (f) => import(pathToFileURL(path.resolve(f)).href);
const { ISLAND_BOX, ISLAND_RIGHT, ISLAND_TILT, islandPoint } = await load("src/stage/scene/island.ts");
const { SHOWS_FROM } = await load("src/stage/scene/layout.ts");
const { materialId } = await load("src/stage/scene/materials.ts");
const frame = JSON.parse(fs.readFileSync(`${WORK}/frame.json`, "utf8"));
for (const [k, a] of Object.entries(ISLAND_BOX)) if (Math.abs(a[0] - frame[k][0]) + Math.abs(a[1] - frame[k][1]) > 1e-6) throw new Error(`land.py and island.ts do not agree about ${k}`);
if (Math.abs(ISLAND_TILT - frame.tilt) > 1e-6) throw new Error("land.py and island.ts do not agree about the tilt");
const { n, cell } = frame;
const raw = fs.readFileSync(`${WORK}/land.f32`);
const H = new Float32Array(raw.buffer, raw.byteOffset, n * n);
const K = fs.readFileSync(`${WORK}/masks.u8`);

// The net: every second cell, without what lies deep in the cloud or behind the mountain.
const STEP = 2;
const w = Math.floor(n / STEP);
const place = (i) => (i - n / 2 + 0.5) * cell;
const P = new Float32Array(w * w * 3);
const N = new Float32Array(w * w * 3);
for (let j = 0; j < w; j++)
  for (let i = 0; i < w; i++) {
    const o = (j * w + i) * 3;
    const x = i * STEP;
    const y = j * STEP;
    P[o] = place(x);
    P[o + 1] = H[y * n + x];
    P[o + 2] = place(y);
    // Its slope over a metre and a half: the picture has the rest (land.py: tangent).
    const at = (a, b) => H[Math.min(n - 1, Math.max(0, b)) * n + Math.min(n - 1, Math.max(0, a))];
    let gx = 0;
    let gy = 0;
    for (let a = -2; a <= 2; a++) {
      gx += (at(x + 4, y + a) - at(x - 4, y + a)) / 8 + (at(x + 2, y + a) - at(x - 2, y + a)) / 4;
      gy += (at(x + a, y + 4) - at(x + a, y - 4)) / 8 + (at(x + a, y + 2) - at(x + a, y - 2)) / 4;
    }
    gx /= 10 * cell;
    gy /= 10 * cell;
    const l = Math.hypot(gx, 1, gy);
    N[o] = -gx / l;
    N[o + 1] = 1 / l;
    N[o + 2] = -gy / l;
  }
// Only what the rim holds.
const RIM = 1024;
const chart = new Float32Array(new Uint8Array(fs.readFileSync(`${WORK}/rim.f32`)).buffer);
const wayOut = (v) => chart[RIM * RIM + Math.min(RIM - 1, (v / w) | 0) * RIM + Math.min(RIM - 1, v % w)];
const grid = [];
for (let j = 0; j + 1 < w; j++)
  for (let i = 0; i + 1 < w; i++) {
    const [a, b, c, d] = [j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1];
    if (Math.max(wayOut(a), wayOut(b), wayOut(c), wayOut(d)) > -0.3) continue;
    if (Math.abs(P[a * 3 + 1] - P[d * 3 + 1]) < Math.abs(P[b * 3 + 1] - P[c * 3 + 1])) grid.push(a, c, d, a, d, b);
    else grid.push(a, c, b, b, c, d);
  }
say(`${(grid.length / 3e6).toFixed(2)}M triangles in the net`);

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;
/** Thins cube by cube, each to the error its place deserves. The cubes move from round to round, so no border stays. */
function thin(I0) {
  const map = new Int32Array(P.length / 3).fill(-1);
  let I = Uint32Array.from(I0);
  const rounds = 3;
  for (let r = 0; r < rounds; r++) {
    const size = 34;
    const cubes = new Map();
    for (let t = 0; t < I.length; t += 3) {
      const m = [0, 1, 2].map((k) => (P[I[t] * 3 + k] + P[I[t + 1] * 3 + k] + P[I[t + 2] * 3 + k]) / 3);
      const key = Math.floor(m[0] / size + r * 0.37) * 4096 + Math.floor(m[2] / size + r * 0.37);
      let c = cubes.get(key);
      if (!c) cubes.set(key, (c = { I: [], x: 0, z: 0, n: 0 }));
      c.I.push(I[t], I[t + 1], I[t + 2]);
      c.x += m[0];
      c.z += m[2];
      c.n++;
    }
    const next = [];
    for (const c of cubes.values()) {
      const [x, z] = [c.x / c.n, c.z / c.n];
      // Behind the crest only the shadow counts.
      const behind = Math.max(0, (-z - 25) / 40) * (x < -30 ? 0.35 : 1);
      const error = Number(arg("error", "1")) * (0.17 + 0.5 * Math.min(2.5, behind)) * (r + 1 < rounds ? 0.7 : 1);
      const back = [];
      const local = Uint32Array.from(c.I, (v) => {
        if (map[v] < 0) {
          map[v] = back.length;
          back.push(v);
        }
        return map[v];
      });
      const Q = new Float32Array(back.length * 3);
      const A = new Float32Array(back.length * 3);
      back.forEach((v, i) => {
        for (let k = 0; k < 3; k++) {
          Q[i * 3 + k] = P[v * 3 + k];
          A[i * 3 + k] = N[v * 3 + k];
        }
        map[v] = -1;
      });
      const [idx] = MeshoptSimplifier.simplifyWithAttributes(local, Q, 3, A, 3, [0.22, 0.22, 0.22], null, 0, error, ["LockBorder", "ErrorAbsolute"]);
      for (const i of idx) next.push(back[i]);
    }
    I = Uint32Array.from(next);
    say(`round ${r + 1}: ${(I.length / 3e3).toFixed(0)}k triangles`);
  }
  return I;
}
const I = thin(grid);

/** The nearest normal whose packed form has only eight bits a side, so the file squeezes it. */
function roundNormal(x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / s;
  let v = y / s;
  if (z <= 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
  const q = (t) => (Math.min(255, Math.round(((t * 0.5 + 0.5) * 4095) / 16)) * 32) / 4095 - 1;
  u = q(u);
  v = q(v);
  const m = 1 - Math.abs(u) - Math.abs(v);
  if (m < 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
  const l = Math.hypot(u, v, m) || 1;
  return [u / l, v / l, m / l];
}

// Pieces of the size one looks at, each on one of the two pictures.
const SEAM = 18;
const size = 74;
const pieces = new Map();
for (let t = 0; t < I.length; t += 3) {
  const m = [0, 2].map((k) => (P[I[t] * 3 + k] + P[I[t + 1] * 3 + k] + P[I[t + 2] * 3 + k]) / 3);
  const side = m[0] < SEAM ? "left" : "right";
  const key = `${side}-${Math.floor(m[0] / size + 0.5)}_${Math.floor(m[1] / size + 0.2)}`;
  if (!pieces.has(key)) pieces.set(key, { side, I: [] });
  pieces.get(key).I.push(I[t], I[t + 1], I[t + 2]);
}
const origin = islandPoint(0, 0, 0);
const [ax, az] = [islandPoint(1, 0, 0), islandPoint(0, 1, 0)].map((p) => [p[0] - origin[0], p[2] - origin[2]]);
const meshes = [];
for (const [name, piece] of pieces) {
  if (piece.I.length < 36) continue;
  const map = new Map();
  const indices = Uint32Array.from(piece.I, (v) => {
    if (!map.has(v)) map.set(v, map.size);
    return map.get(v);
  });
  const count = map.size;
  const mesh = { name: `icefire-${name}`, positions: new Float32Array(count * 3), normals: new Float32Array(count * 3), masks: new Uint8Array(count * 4), materials: materialId(`island_${piece.side}`), indices };
  for (const [v, i] of map) {
    mesh.positions.set(islandPoint(P[v * 3], P[v * 3 + 2], P[v * 3 + 1]), i * 3);
    const [a, b, c] = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    mesh.normals.set(roundNormal(a * ax[0] + c * az[0], b, a * ax[1] + c * az[1]), i * 3);
    const cellAt = ((v / w) | 0) * STEP * n + (v % w) * STEP;
    // Occlusion; and where growth is painted elsewhere, how much light goes through: only ice lets any.
    mesh.masks[i * 4] = Math.min(255, Math.round(K[cellAt * 3] / 12) * 12);
    mesh.masks[i * 4 + 2] = K[cellAt * 3 + 1] > 127 ? 255 : 0;
  }
  meshes.push(buildMesh(mesh, { levels: 4, ratio: 0.3, lockBorder: true, step: 1 / 16, weightNormal: 0.3 }));
}
const inst = meshes.map((_, i) => ({ mesh: i, matrix: IDENTITY, flags: INSTANCE.castShadow, range: [SHOWS_FROM.icefire, 65535] }));
// What hangs below the rim, and pieces of both kinds that have broken off and hover beside it.
const rim = JSON.parse(fs.readFileSync("out/island/rim.json", "utf8"));
const { under } = await load("scripts/stage/island/under.mjs");
const { stone } = await load("scripts/stage/isles/stone.mjs");
const turn = Math.atan2(-ISLAND_RIGHT[1], ISLAND_RIGHT[0]);
const hung = under(rim);
const add = (mesh, matrix, o = {}) => {
  if (!meshes.includes(mesh)) meshes.push(mesh);
  inst.push({ mesh: meshes.indexOf(mesh), matrix, flags: INSTANCE.castShadow, range: [SHOWS_FROM.icefire, 65535], ...o });
};
for (const m of [hung.stone, hung.ice]) add(m, placement(islandPoint(0, 0, rim.cut), turn, 1));
add(hung.lava, placement(islandPoint(0, 0, rim.cut), turn, 1), { flags: 0 });
const bits = [stone("slab", { levels: 3 }).mesh, stone("chip", { levels: 3 }).mesh];
for (const [r, t, y, size, k] of [[-104, 92, 188, 1.5, 1], [-112, 84, 180, 0.8, 0], [-98, 100, 177, 0.55, 1], [-138, 6, 186, 1.1, 0]])
  add(bits[k], placement(islandPoint(r, t, y), r * 0.7 + y, size), { tint: [0.42, 0.40, 0.42] });
fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, "rock-range-icefire.spk");
const e = writePack(file, meshes, inst);
fs.writeFileSync(file, gzipSync(fs.readFileSync(file), { level: 9 }));
fs.writeFileSync(path.join(OUT, "rock-range-icefire.meta.json"), JSON.stringify({ first: false }));
// The cloud's map of the rock may still have the mountain that stood here. What it gets instead is a low mound under the
// island: that map also says where the sun is hidden, and so the island throws its shade on the sea. Run this again after
// rock-stops.mjs, which writes that map anew.
{
  const { HEIGHTS: { size: across, texel, x: X0, z: Z0, step, base } } = await load("src/stage/passes/air/standin.ts");
  const { ICE_FIRE } = await load("src/stage/scene/layout.ts");
  const map = path.join(OUT, "height.bin");
  const all = new Uint16Array(new Uint8Array(gunzipSync(fs.readFileSync(map))).buffer);
  const later = all.subarray(across * across);
  const [ci, cj] = [Math.floor((ICE_FIRE.center[0] - X0) / texel), Math.floor((ICE_FIRE.center[2] - Z0) / texel)];
  const stood = (i, j) => Math.hypot(i - ci, j - cj) * texel < 215 && later[j * across + i] * step + base > 88;
  const queue = later[cj * across + ci] * step + base > 230 ? [[ci, cj]] : []; // the mound that takes its place is lower
  let gone = 0;
  while (queue.length) {
    const [i, j] = queue.pop();
    if (!stood(i, j)) continue;
    later[j * across + i] = 0;
    gone++;
    queue.push([i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]);
  }
  const [x0, , z0] = islandPoint(0, 0, 0);
  for (let j = cj - 130; j < cj + 130; j++)
    for (let i = ci - 130; i < ci + 130; i++) {
      const [x, z] = [X0 + (i + 0.5) * texel - x0, Z0 + (j + 0.5) * texel - z0];
      const [r, t] = [x * ax[0] + z * ax[1], x * az[0] + z * az[1]];
      const [u, v] = [Math.round(r / (2 * cell) + RIM / 2 - 0.5), Math.round(t / (2 * cell) + RIM / 2 - 0.5)];
      if (u < 0 || v < 0 || u >= RIM || v >= RIM) continue;
      const deep = Math.min(1, Math.max(0, -chart[RIM * RIM + v * RIM + u] / 45));
      if (deep > 0) later[j * across + i] = Math.max(later[j * across + i], Math.round((100 + 115 * deep * deep * (3 - 2 * deep) - base) / step));
    }
  fs.writeFileSync(map, gzipSync(Buffer.from(all.buffer), { level: 9 }));
  say(`height.bin: ${gone} cells of the old mountain taken out, the island's shade put in`);
}
say(`${meshes.length} pieces, ${(meshes.reduce((s, m) => s + m.lods[0].tris, 0) / 1e3).toFixed(0)}k triangles at full detail, ${(e.counts.tris / 1e3).toFixed(0)}k with all levels, ${(fs.statSync(file).size / 1e6).toFixed(2)} MB`);
