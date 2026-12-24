// The light the fires of src/stage/scene/fx.ts throw on what is near: writes lamps-fx.json into a scene folder.
//
//   node scripts/stage/fx-lamps.mjs [public/sect/stage]
//
// Where a stop's own builder has put a warm lamp at the same fire, that one stays and this one is left out.
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// The table imports its neighbours the way the page's bundler does, without ".ts".
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith(".")) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const { fxLamps } = await import(pathToFileURL(path.resolve("src/stage/scene/fx.ts")).href);

const dir = process.argv[2] ?? "public/sect/stage";
const others = fs
  .readdirSync(dir)
  .filter((f) => /^lamps(-.*)?\.json$/.test(f) && f !== "lamps-fx.json")
  .flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).map((l) => ({ ...l, file: f })));
const own = fxLamps().filter((l) => {
  const twin = others.find((o) => Math.hypot(...o.position.map((v, i) => v - l.position[i])) < Math.max(1.6, l.reach * 0.12) && o.color[0] > l.color[0] * 0.3);
  if (twin) console.log(`fire at ${l.position.join(", ")}: lit by ${twin.file}`);
  return !twin;
});
fs.writeFileSync(path.join(dir, "lamps-fx.json"), JSON.stringify(own));
console.log(`${dir}/lamps-fx.json: ${own.length} lamps`);
