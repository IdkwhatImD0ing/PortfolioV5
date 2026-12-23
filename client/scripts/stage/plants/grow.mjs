// Grows every plant of the flight and sets them out. In this order, after a change to the sheets or the shapes:
//
//   python scripts/stage/plants/textures.py            sheets -> page textures and out/plants/sprays.json
//   node scripts/stage/plants/grow.mjs --far           lists what the far pictures are drawn from
//   python scripts/stage/plants/textures.py --far      draws them into the sheets
//   node scripts/stage/plants/grow.mjs                 public/sect/stage/plants-*.spk
//
//   node scripts/stage/plants/grow.mjs --stop steles   public/sect/stage/plants-steles.spk (stops.mjs); all: grow-stops.sh
//   node scripts/stage/plants/grow.mjs --later vine-a,cypress-a   out/plants3/show: kinds of the later stops, for the lab
//   node scripts/stage/plants/grow.mjs --show          out/plants/show: one of each, standing in rows, for the lab
import os from "node:os";
import { SPRIGS, sprig } from "./blossom.mjs";
import { writeFar } from "./far.mjs";
import { FOREST, forestTree } from "./forest.mjs";
import { FANS, fan } from "./pine.mjs";

os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
const has = (f) => process.argv.includes(`--${f}`);
const t0 = Date.now();
const say = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`, ...x);

if (has("far")) {
  // The round trees' own pictures are made of leaves, so they cannot be drawn from the needles' sheet; they keep to
  // their second level instead.
  const n = writeFar("needles", [...FANS.map((k) => ({ id: k.id, mesh: fan(k).leaves })), ...FOREST.filter((f) => !f.round).map((f) => ({ id: f.id, tall: true, mesh: forestTree(f, () => undefined) }))]);
  const b = writeFar("blossom", SPRIGS.map((k) => ({ id: k.id, mesh: sprig(k).leaves })));
  say(`${n} + ${b} far pictures to draw`);
} else if (has("stop")) {
  const { growStop } = await import("./stops.mjs");
  for (const id of process.argv[process.argv.indexOf("--stop") + 1].split(",")) await growStop(id, (...x) => say(id, ...x));
} else if (has("later")) await (await import("./show.mjs")).showLater(say, process.argv[process.argv.indexOf("--later") + 1].split(","));
else if (has("show")) await (await import("./show.mjs")).show(say);
else await (await import("./place.mjs")).place(say);
