// The forge's qi wheel, the part that lies in packs. From client/:
//
//   node scripts/stage/forge-qi.mjs            both steps, then the scene's index
//   node scripts/stage/forge-qi.mjs --strip    only takes the chains and the stones they were made fast to out of the packs
//
// The relics used to hang on chains over eleven stones. Now they ride the wheel (src/stage/scene/movers.ts), so the chains
// leave forge-relics.spk, and the stones with their heaps of chain leave forge-ding.spk. What stands and floats there
// instead (blender/xianxia-sect/stage/forge/qi.py) goes into forge-qi.spk. The light baked into the other meshes stays.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { readPack, savePack, writePack } from "./pack-lib.mjs";
import { rawToMeshes, readRaw } from "./raw.mjs";

const OUT = "public/sect/stage";
const RAW = "../blender/xianxia-sect/stage/out/forge/raw/forge-qi.json";

/** Takes meshes out of a pack, with everything that belongs to them alone. */
function strip(name, gone) {
  const file = path.join(OUT, `${name}.spk`);
  const pack = readPack(file);
  const old = pack.head.meshes;
  if (!old.some((m) => gone.test(m.name))) return;
  const [vertices, tris, clusters, light, meshes, instances] = ["vertices", "tris", "clusters", "light", "meshes", "instances"].map(pack.words);
  const place = [];
  const keep = { vertices: [], tris: [], clusters: [], light: [], meshes: [], instances: [] };
  const total = { vertices: 0, tris: 0, clusters: 0, lights: 0, meshes: 0, instances: 0 };
  const from = (o, k, end) => (o + 44 < meshes.length ? meshes[o + 44 + k] : end);
  old.forEach((m, i) => {
    if (gone.test(m.name)) return;
    const r = meshes.slice(i * 44, i * 44 + 44);
    const [v0, v1] = [r[14], from(i * 44, 14, vertices.length / 6)];
    const c0 = r[20];
    const c1 = r[20 + (r[12] - 1) * 4] + r[21 + (r[12] - 1) * 4];
    const c = clusters.slice(c0 * 8, c1 * 8);
    const t0 = c[6];
    const t1 = c[c.length - 2] + ((c[c.length - 1] >>> 8) & 255);
    for (let k = 0; k < c.length; k += 8) {
      c[k + 5] += total.vertices - v0;
      c[k + 6] += total.tris - t0;
    }
    const lit = r[13] & 2 ? v1 - v0 : 0;
    if (lit) keep.light.push(light.slice(r[15] * 2, (r[15] + lit) * 2));
    r[14] = total.vertices;
    r[15] = total.lights;
    for (let l = 0; l < r[12]; l++) r[20 + l * 4] += total.clusters - c0;
    keep.vertices.push(vertices.slice(v0 * 6, v1 * 6));
    keep.tris.push(tris.slice(t0, t1));
    keep.clusters.push(c);
    keep.meshes.push(r);
    place[i] = total.meshes++;
    total.vertices += v1 - v0;
    total.tris += t1 - t0;
    total.clusters += c1 - c0;
    total.lights += lit;
  });
  for (let i = 0; i < instances.length; i += 20) {
    if (place[instances[i + 12]] === undefined) continue;
    const r = instances.slice(i, i + 20);
    r[12] = place[r[12]];
    keep.instances.push(r);
    total.instances++;
  }
  const sections = Object.fromEntries(
    Object.entries(keep).map(([key, list]) => {
      const words = new Uint32Array(list.reduce((s, a) => s + a.length, 0));
      let o = 0;
      for (const a of list) {
        words.set(a, o);
        o += a.length;
      }
      return [key, words];
    }),
  );
  const done = savePack(file, { ...pack.head, counts: total, meshes: old.filter((m) => !gone.test(m.name)) }, sections);
  console.log(`${name}: ${old.length - total.meshes} meshes and ${instances.length / 20 - total.instances} parts taken out, ${(done.bytes / 1e6).toFixed(2)} MB`);
}

strip("forge-relics", /^chain4$/);
strip("forge-ding", /^(stand\d|chain\.heap)$/);

/**
 * Each relic had a small lamp or two before its face, as red as the melt under it. They go along now, and shine like what
 * carries the relics: pale, so that jade is green, gold is gold and paper is white beside the fire.
 */
const { MOVERS } = await import(pathToFileURL(path.resolve("src/stage/scene/movers.ts")).href);
const rides = MOVERS.flatMap((m) => m.moves.filter((v) => v.kind === "ride" && !/-[bc]$/.test(m.name)).map((v) => ({ name: m.name, at: v.at })));
const PALE = [138, 121, 86];
const lampFile = path.join(OUT, "lamps-forge.json");
const lamps = JSON.parse(fs.readFileSync(lampFile, "utf8"));
for (const r of rides)
  for (const l of lamps) {
    const [x, y, z] = l.position.map((v, k) => v - r.at[k]);
    const before = Math.abs(Math.hypot(x, z) - 4.2) < 0.06 && Math.abs(y + 3.4) < 0.6 && l.color[0] === 173;
    const within = Math.hypot(x, y, z) < 1.0 && Math.hypot(x, z) < 0.2;
    if (l.rides === r.name && l.size === 0.9 && l.color[0] > 80) l.color = PALE;
    if (l.rides || (!before && !within && !(r.name.endsWith("bank") && l.color[0] === 72))) continue;
    l.rides = r.name;
    if (before) l.color = PALE;
  }
fs.writeFileSync(lampFile, `${JSON.stringify(lamps)}\n`);
console.log(`${lamps.filter((l) => l.rides).length} lamps ride with the relics`);

if (!process.argv.includes("--strip")) {
  if (!fs.existsSync(RAW)) throw new Error("blender/xianxia-sect/stage/forge/qi.py has not been run (box.sh run forge/qi.py)");
  const { meshes, instances } = rawToMeshes(readRaw(RAW), { levels: 3, lit: false, mesh: () => ({ ratio: 0.25 }) });
  const done = writePack(`${OUT}/forge-qi.spk`, meshes, instances);
  console.log(`forge-qi: ${meshes.length} meshes, ${instances.length} parts, ${done.counts.vertices} vertices, ${(done.bytes / 1e6).toFixed(2)} MB`);
}
execFileSync(process.execPath, ["scripts/stage/build-scene.mjs", OUT], { stdio: "inherit" });
