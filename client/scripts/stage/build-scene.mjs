// Puts a scene's index together from its parts, and writes the material names for Blender.
//
//   node scripts/stage/build-scene.mjs <scene folder> [--squeeze]
//
// The folder holds packs (*.spk), textures.json (from textures.mjs), lamps*.json, volume.json. A pack may have a
// sidecar <name>.meta.json with { range: [from, to] }: the frames it can be seen from.
// --squeeze is the last step before the files go out, after the light bake: it packs them about 15% smaller.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { lightEntries, readPlain, revOf } from "./pack-lib.mjs";

const dir = process.argv[2] ?? "public/sect/stage";
const read = (f, d) => (fs.existsSync(path.join(dir, f)) ? JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) : d);
// Node strips the types; the file only imports a type.
const { MATERIALS } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
const { neededAt, showsFrom } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
fs.mkdirSync("../blender/xianxia-sect/stage", { recursive: true });
fs.writeFileSync("../blender/xianxia-sect/stage/materials.json", JSON.stringify(MATERIALS.map((m) => m.name)) + "\n");

if (process.argv.includes("--squeeze")) {
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".spk") || f.endsWith(".vol"))) {
    const file = path.join(dir, f);
    fs.writeFileSync(file, gzipSync(readPlain(file), { level: 9 }));
  }
}

const unbaked = [];
const packs = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".spk"))
  .sort()
  .map((f) => {
    const data = readPlain(path.join(dir, f));
    const head = JSON.parse(data.toString("utf8", 8, 8 + data.readUInt32LE(4)));
    const id = f.replace(/\.spk$/, "");
    if (!head.baked) unbaked.push(id);
    const { range = [0, 65535], ...more } = read(`${id}.meta.json`, {});
    // Where it can be seen, and where a visitor who arrives has to wait for it (layout.ts).
    return { id, file: f, bytes: fs.statSync(path.join(dir, f)).size, counts: head.counts, ...more, range: [Math.max(range[0], showsFrom(id)), range[1]], first: neededAt(id) };
  });
const tex = read("textures.json", { sizes: { tile: 64, scan: 64, leaf: 64 }, textures: [] });
// lamps.json, and one lamps-<part>.json from each builder.
const lamps = fs.readdirSync(dir).filter((f) => /^lamps(-.*)?\.json$/.test(f)).sort().flatMap((f) => read(f, []));
const scene = { version: 1, packs, textures: tex.textures, sizes: tex.sizes, materials: MATERIALS, lamps };
// The page asks for a listed file as <file>?v=<rev> and the browser keeps that for a year: other bytes, other rev.
for (const p of scene.packs) p.rev = revOf(dir, p.file);
const volume = read("volume.json", undefined);
if (volume) {
  scene.volume = { grids: volume.grids };
  scene.packs.push(...lightEntries(dir, volume, neededAt));
}
for (const t of scene.textures) t.rev = revOf(dir, t.color, t.normal, t.color1k, t.normal1k);
fs.writeFileSync(path.join(dir, "scene.json"), JSON.stringify(scene));
const mb = (list) => (list.reduce((s, x) => s + x.bytes, 0) / 1e6).toFixed(1);
console.log(`${dir}: ${packs.length} packs ${mb(packs)} MB (before Enter ${mb(packs.filter((p) => p.first[0] <= 27))}), ${tex.textures.length} textures ${mb(tex.textures)} MB, ${scene.lamps.length} lamps`);
if (unbaked.length) console.log(`light not baked yet for ${unbaked.join(", ")}: node scripts/stage/bake.mjs --scene ${dir}`);
