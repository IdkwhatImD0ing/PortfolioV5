// The spike's scene: today's gate, terrace and backdrop geometry, as they are, in the new renderer's format.
import fs from "node:fs";
import { creasedNormals, readGlb } from "./glb.mjs";
import { buildMesh, IDENTITY, INSTANCE, writePack } from "./pack-lib.mjs";

const OUT = process.argv[2] ?? "out/spike";
const SRC = "public/sect/full";
const materials = [
  { name: "stone", tint: [0.42, 0.4, 0.37], rough: 0.25, wet: 1 },
  { name: "rock", tint: [0.24, 0.22, 0.2], rough: 0.35 },
  { name: "glaze", tint: [0.03, 0.1, 0.09], rough: -0.25 },
  { name: "metal", tint: [0.75, 0.52, 0.2], rough: -0.15, metal: 1 },
  { name: "ground", tint: [0.08, 0.1, 0.04], rough: 0.4 },
  { name: "paving", tint: [0.36, 0.34, 0.31], rough: 0.2, wet: 1, pools: true },
  { name: "glow", tint: [1, 0.6, 0.25], glow: 0.35 },
];
const id = (n) => {
  if (/rock/.test(n)) return 1;
  if (/glaze/.test(n)) return 2;
  if (/metal/.test(n)) return 3;
  if (/ground/.test(n)) return 4;
  if (/paving/.test(n)) return 5;
  if (/glow/.test(n)) return 6;
  return 0;
};
const packs = [];
for (const name of ["gate", "mirror", "backdrop"]) {
  const t = Date.now();
  const list = (await readGlb(`${SRC}/${name}.glb.gz`)).filter((m) => !m.instanced && !/hotspot/.test(m.name));
  const meshes = [];
  for (const m of list) {
    const src = m.normals ? m : creasedNormals(m);
    // Many small pieces give the levels of detail something to work with.
    meshes.push(buildMesh({ ...src, materials: id(m.material) }, { levels: 4, twoSided: true }));
  }
  const entry = writePack(`${OUT}/${name}.spk`, meshes, meshes.map((_, i) => ({ mesh: i, matrix: IDENTITY, flags: INSTANCE.castShadow })));
  packs.push({ ...entry, id: name, range: [0, 65535], first: true });
  console.log(name, entry.counts, `${(entry.bytes / 1e6).toFixed(1)} MB`, `${Date.now() - t} ms`);
}
fs.writeFileSync(`${OUT}/scene.json`, JSON.stringify({ version: 1, packs, textures: [], sizes: { tile: 64, scan: 64, leaf: 64 }, materials, lamps: [] }));
