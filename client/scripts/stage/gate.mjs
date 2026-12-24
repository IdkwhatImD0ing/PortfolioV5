// Packs the Mountain Gate, its court, the great stair and the monuments, and writes their lamps.
//
//   node scripts/stage/gate.mjs [paifang court stair monuments]
//
// Reads what blender/xianxia-sect/stage/gate/export.py brought back to stage/out/gate/raw.
import fs from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";
import { readRaw, rawToMeshes } from "./raw.mjs";
import { writePack } from "./pack-lib.mjs";

const SRC = "../blender/xianxia-sect/stage/out/gate";
const OUT = "public/sect/stage";
const all = ["paifang", "court", "stair", "monuments"];
/**
 * Largest change of shape, in metres, that stays under half a pixel from the nearest point of the flight: what we
 * fly past at arm's length is kept, what hangs overhead or lies down the stair is not.
 */
const finest = { paifang: 0.0125, court: 0.0085, stair: 0.012, monuments: 0.0145 };
const near = /^(column|strap|foot\d|drum|strut|plaque|medallion|stonelantern|stairlantern)/;
/** Never seen from close by: the stair under the cloud, walls that the rock covers. */
const far = /^(stair\.(low|outer)|court\.(front|sidewall|backwall))/;
const edge = { court: 2.2, stair: 1.8 };
const want = process.argv.slice(2).filter((a) => all.includes(a));

/** Takes out the triangles nobody can get close enough to see. */
function lighten(m, error) {
  const n = m.positions.length / 3;
  if (m.indices.length < 900 || /^(weed|cloth|run|eave|rafter|cap|stairweed)/.test(m.name)) return m;
  const attrs = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) attrs[i * 6 + k] = m.normals[i * 3 + k];
    attrs[i * 6 + 3] = m.masks[i * 4] / 255;
    attrs[i * 6 + 4] = m.masks[i * 4 + 1] / 255;
    attrs[i * 6 + 5] = m.masks[i * 4 + 2] / 255;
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

/** Open air in sixteen steps, growth and wet in eight: the page's own noise hides the rest, and it packs far smaller. */
function coarseMasks(m) {
  if (m.name.startsWith("blade")) return m; // rust ends in a line there, and steps would show
  for (let i = 0; i < m.masks.length; i += 4) {
    m.masks[i] = Math.round(m.masks[i] / 17) * 17;
    m.masks[i + 2] = Math.round(Math.round(m.masks[i + 2] / 36.43) * 36.43);
    // On a laid stone this one is how deep it lies under its water: every step counts.
    if (m.tint[i + 3] >= 126) m.masks[i + 3] = Math.round(Math.round(m.masks[i + 3] / 36.43) * 36.43);
  }
  return m;
}

let bytes = 0;
for (const part of want.length ? want : all) {
  const raw = readRaw(`${SRC}/raw/gate-${part}.json`);
  const before = raw.meshes.reduce((t, m) => t + m.indices.length / 3, 0);
  raw.meshes = raw.meshes.map((m) => coarseMasks(lighten(m, m.name.startsWith("blade") ? 0.003 : near.test(m.name) ? 0.004 : far.test(m.name) ? 0.03 : finest[part])));
  const after = raw.meshes.reduce((t, m) => t + m.indices.length / 3, 0);
  console.log(`  ${part}: ${Math.round(before / 1000)}k -> ${Math.round(after / 1000)}k triangles`);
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
    levels: 3,
    edge: edge[part],
    mesh: (name) => ({
      // A millimetre or so is as fine as anyone will see, and coarse steps pack far smaller than the finest that fit.
      step: Math.max(size.get(name) / 65500, size.get(name) < 1.2 ? 0.0006 : 0.002),
      ratio: 0.18,
      ...(name.startsWith("cloth") ? { wind: true } : {}),
    }),
  });
  const done = writePack(`${OUT}/gate-${part}.spk`, meshes, instances);
  bytes += done.bytes;
  const tris = instances.reduce((s, x) => s + meshes[x.mesh].lods[0].tris, 0);
  const own = meshes.reduce((s, m) => s + m.lods[0].tris, 0);
  console.log(`gate-${part}: ${meshes.length} meshes, ${instances.length} instances, ${Math.round(own / 1000)}k triangles of its own, ${Math.round(tris / 1000)}k placed, ${(done.bytes / 1e6).toFixed(2)} MB`);
}
console.log(`${(bytes / 1e6).toFixed(2)} MB`);

const CANDELA = 150;
const lamps = ["gate", "court", "stair"].flatMap((f) => JSON.parse(fs.readFileSync(`${SRC}/lamps.${f}.json`, "utf8")));
fs.writeFileSync(
  `${OUT}/lamps-gate.json`,
  JSON.stringify(
    lamps
      .filter((l) => l.power > 0)
      // A flame that is short of air burns redder: warm below 1.
      .map(({ position, power, reach, size, warm = 1 }) => ({ position, color: [1, 0.45 * warm, 0.16 * warm * warm].map((c) => Math.round(power * CANDELA * c)), reach, size, flicker: 0.05 })),
  ),
);
