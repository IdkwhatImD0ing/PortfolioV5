// A stand-in world for looking at the air on its own: the rock of src/stage/scene/layout.ts as plain grey
// masses, today's gate, and the height map the cloud reads, so the light and the pour can be judged before
// the real cliffs are there.
//
//   node scripts/stage/clouds.mjs [out/air] [--rock <height.bin>]   writes scene.json, rock.spk, height.bin
//                                                        (--rock: grey masses from a real height map instead)
//   node scripts/stage/clouds.mjs --check <height.bin>   says where rock and cloud meet in a real height map
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { creasedNormals, readGlb } from "./glb.mjs";
import { buildMesh, IDENTITY, INSTANCE, writePack } from "./pack-lib.mjs";

const load = (f) => import(pathToFileURL(path.resolve(f)).href);
const { HEIGHTS, standInHeights } = await load("src/stage/passes/air/standin.ts");
const layout = await load("src/stage/scene/layout.ts");
const { size: N, texel, x: X0, z: Z0, step, base } = HEIGHTS;

const check = process.argv.indexOf("--check");
if (check > 0) {
  const raw = new Uint16Array(fs.readFileSync(process.argv[check + 1]).buffer.slice(0));
  const at = (x, z) => raw[Math.floor((z - Z0) / texel) * N + Math.floor((x - X0) / texel)] * step + base;
  for (const [x, y, z] of layout.POUR_RIDGE) {
    let top = -Infinity;
    for (let d = -14; d <= 14; d += 2) top = Math.max(top, at(x, z + d));
    const face = [10, 20, 30, 45, 60].map((d) => at(x + d * 0.4, z + d).toFixed(0));
    console.log(`ridge x ${x}: planned crest ${y}, rock ${top.toFixed(1)}, cloud over it ${(layout.CLOUDS.behindRidge - top).toFixed(1)} m, face below ${face.join(" ")}`);
  }
  process.exit(0);
}

const OUT = process.argv[2] ?? "out/air";
fs.mkdirSync(OUT, { recursive: true });
const given = process.argv.indexOf("--rock");
const H = given > 0 ? Float32Array.from(new Uint16Array(fs.readFileSync(process.argv[given + 1]).buffer.slice(0)), (v) => v * step + base) : standInHeights(layout);
fs.writeFileSync(`${OUT}/height.bin`, Buffer.from(Uint16Array.from(H, (h) => Math.max(0, Math.min(65535, Math.round((h - base) / step)))).buffer));

const h = (i, j) => H[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];
const TILE = 60;
const meshes = [];
for (let tj = 0; tj < N / TILE; tj++)
  for (let ti = 0; ti < N / TILE; ti++) {
    const w = TILE + 1;
    const positions = new Float32Array(w * w * 3);
    const normals = new Float32Array(w * w * 3);
    const indices = [];
    let top = -Infinity;
    for (let b = 0; b < w; b++)
      for (let a = 0; a < w; a++) {
        const i = ti * TILE + a;
        const j = tj * TILE + b;
        const y = Math.max(h(i, j), -160);
        top = Math.max(top, y);
        const o = (b * w + a) * 3;
        positions.set([X0 + (i + 0.5) * texel, y, Z0 + (j + 0.5) * texel], o);
        const n = [h(i - 1, j) - h(i + 1, j), 2 * texel, h(i, j - 1) - h(i, j + 1)];
        const l = Math.hypot(...n);
        normals.set(n.map((v) => v / l), o);
        if (a < TILE && b < TILE) {
          const k = b * w + a;
          indices.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
        }
      }
    if (top > -120) meshes.push(buildMesh({ name: `rock ${ti} ${tj}`, positions, normals, indices: Uint32Array.from(indices), materials: 1 }, { levels: 5, twoSided: true, lockBorder: true, targetError: 0.02 }));
  }
const rock = writePack(`${OUT}/rock.spk`, meshes, meshes.map((_, i) => ({ mesh: i, matrix: IDENTITY, flags: INSTANCE.castShadow })));

// Today's gate and court, for scale and for shadows. The gate's own frame is in the old backdrop file.
const materials = [
  { name: "stone", tint: [0.3, 0.29, 0.27], rough: 0.25, wet: 1 },
  { name: "rock", tint: [0.16, 0.15, 0.14], rough: 0.35 },
  { name: "glaze", tint: [0.03, 0.1, 0.09], rough: -0.25 },
  { name: "metal", tint: [0.75, 0.52, 0.2], rough: -0.15, metal: 1 },
  { name: "ground", tint: [0.05, 0.06, 0.03], rough: 0.4 },
  { name: "paving", tint: [0.26, 0.25, 0.23], rough: 0.2, wet: 1, pools: true },
  { name: "glow", tint: [1, 0.6, 0.25], glow: 0.35 },
];
const id = (n) => Math.max(0, materials.findIndex((m) => n.includes(m.name)));
const inGate = ([x, y, z]) => Math.abs(x) < 26 && y > 39.5 && y < 80 && z > -2 && z < 26;
const pieces = [];
for (const [file, keep] of [["gate", () => true], ["backdrop", inGate]])
  for (const m of await readGlb(`public/sect/full/${file}.glb.gz`)) {
    if (m.instanced || /hotspot/.test(m.name)) continue;
    const src = m.normals ? m : creasedNormals(m);
    const p = src.positions;
    const corner = (t) => [0, 1, 2].map((k) => (p[src.indices[t] * 3 + k] + p[src.indices[t + 1] * 3 + k] + p[src.indices[t + 2] * 3 + k]) / 3);
    const indices = [];
    for (let t = 0; t < src.indices.length; t += 3) if (keep(corner(t))) indices.push(src.indices[t], src.indices[t + 1], src.indices[t + 2]);
    if (indices.length > 300) pieces.push(buildMesh({ ...src, indices: Uint32Array.from(indices), materials: id(m.material) }, { levels: 4, twoSided: true }));
  }
const gate = writePack(`${OUT}/gate.spk`, pieces, pieces.map((_, i) => ({ mesh: i, matrix: IDENTITY, flags: INSTANCE.castShadow })));
const packs = [{ ...gate, id: "gate" }, { ...rock, id: "rock" }].map((e) => ({ ...e, range: [0, 65535], first: true }));
fs.writeFileSync(`${OUT}/scene.json`, JSON.stringify({ version: 1, packs, textures: [], sizes: { tile: 64, scan: 64, leaf: 64 }, materials, lamps: [] }));
console.log(OUT, `${packs.map((e) => `${e.id} ${e.counts.tris} triangles`).join(", ")}`);
