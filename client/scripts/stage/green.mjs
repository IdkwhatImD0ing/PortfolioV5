// The green country round the flight: forested mountains out of the cloud, ridge behind ridge.
//
//   node scripts/stage/green.mjs            public/sect/stage/rock-green.spk, plants-green.spk and plants-cling.spk
//   node scripts/stage/green.mjs --carve    anew from the crest lines (green/land.mjs); else the maps in out/green are taken
//
//   --rock   the rock builder has written a new height.bin: take it as the rock to build on
//
// It also writes what it knows of the land into height.bin. Then: node scripts/stage/build-scene.mjs public/sect/stage. It needs out/plants/sprays.json (plants/textures.py).
import fs from "node:fs";
import os from "node:os";
import { gzipSync } from "node:zlib";
import { INSTANCE, writePack } from "./pack-lib.mjs";
import { carveAll } from "./green/land.mjs";
import { clingTo } from "./green/cling.mjs";
import { outcrops } from "./green/outcrops.mjs";
import { raised, survey } from "./green/sight.mjs";
import { skin } from "./green/skin.mjs";
import { CLINGS, cling, NEAR_STANDS, SLOPES, STANDS, stand } from "./green/trees.mjs";
import { plantWoods } from "./green/woods.mjs";
import { materialId } from "./plants/lib.mjs";

os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
const OUT = "public/sect/stage";
const WORK = "out/green";
const t0 = Date.now();
const say = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`, ...x);
const land = carveAll(WORK, process.argv.includes("--carve"), say);
/** The rock map as the rock builder leaves it (rock-stops.mjs). A copy is kept, so that building twice does not build on itself. */
const ROCK_MAP = `${WORK}/height-rock.bin`;
if (!fs.existsSync(ROCK_MAP) || process.argv.includes("--rock")) fs.copyFileSync(`${OUT}/height.bin`, ROCK_MAP);
const sight = survey(OUT, land, ROCK_MAP);
say("looked at from the whole flight", sight.map((s) => `${((s.first.reduce((n, f) => n + (f > 0), 0) * 64) / 1e6).toFixed(2)} km2`).join(", "));

const pack = (file, meshes, instances) => {
  const e = writePack(file, meshes, instances);
  fs.writeFileSync(file, gzipSync(fs.readFileSync(file), { level: 9 }));
  say(`${file}: ${(fs.statSync(file).size / 1e6).toFixed(2)} MB`, JSON.stringify(e.counts));
};
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const cliffs = outcrops({ dir: OUT, land, sight, say });
{
  const meshes = [...cliffs.meshes];
  const instances = [...cliffs.instances];
  land.forEach((l, i) => {
    const look = { rock: materialId(l.feet ? "crag" : "cliff_far"), wood: materialId("turf"), under: l.name === "behind" ? land[0].map : undefined };
    for (const mesh of skin(l, sight[i], look)) {
      const own = { mesh: meshes.push(mesh) - 1, range: [l.from, l.to] };
      // The shadow is thrown from three metres lower: the ground's levels are too rough to shade themselves with.
      instances.push({ ...own, matrix: IDENTITY, flags: 0 }, { ...own, matrix: IDENTITY.map((v, k) => (k === 7 ? -3 : v)), flags: INSTANCE.castShadow | INSTANCE.shadowOnly });
    }
  });
  pack(`${OUT}/rock-green.spk`, meshes, instances);
}
{
  const made = [...STANDS, ...NEAR_STANDS].flatMap((s) => (s.plain ? [0] : s.slopes ?? SLOPES).map((slope) => ({ ...s, slope, ...stand(s, slope) })));
  const meshes = made.map((s) => s.mesh.leaves({ wind: false }));
  made.forEach((s, i) => say(`  ${s.mesh.name}: ${s.trees.length} trees, ${meshes[i].lods.map((l) => l.tris).join(" / ")} triangles, ${meshes[i].counts.vertices} vertices`));
  pack(`${OUT}/plants-green.spk`, meshes, plantWoods({ land, maps: cliffs.maps, sight, kinds: made, say }));
}
{
  const meshes = CLINGS.map((c) => cling(c).leaves({ wind: false }));
  meshes.forEach((m) => say(`  ${m.name}: ${m.lods.map((l) => l.tris).join(" / ")} triangles, ${m.counts.vertices} vertices`));
  pack(`${OUT}/plants-cling.spk`, meshes, clingTo({ dir: OUT, rock: ROCK_MAP, say, index: Object.fromEntries(CLINGS.map((c, i) => [c.id, i])) }));
}
// The clouds have to know of it all, or they lie through the slopes: the rock map gets the green country's heights too.
fs.writeFileSync(`${OUT}/height.bin`, raised(ROCK_MAP, land, cliffs.maps));
say("height.bin written");
