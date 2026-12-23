// Which meshes each hotspot of meta.json is made of, where its box alone picks the wrong thing: boxes overlap (the
// notice wall's plates, the rows of steles), hold more than the thing (stairs under the blossom, the pavilion by
// the fall) or hold something that moves. The boxes themselves stay.
//
//   node scripts/stage/hotspots.mjs [scene folder]     then collision.mjs, then click-check.mjs
import fs from "node:fs";
import path from "node:path";
import { readPack } from "./pack-lib.mjs";

const dir = process.argv[2] ?? "public/sect/stage";

/** Where each instance of the meshes passing `test` stands, in plan. */
function places(pack, test) {
  const p = readPack(path.join(dir, pack));
  const [meshes, inst] = ["meshes", "instances"].map(p.words);
  const [mf, nf] = [new Float32Array(meshes.buffer), new Float32Array(inst.buffer)];
  const out = [];
  for (let i = 0; i < inst.length; i += 20) {
    const name = p.head.meshes[inst[i + 12]].name;
    if (!test.test(name)) continue;
    const m = inst[i + 12] * 44;
    const at = (r) => nf[i + r] * mf[m + 4] + nf[i + r + 1] * mf[m + 5] + nf[i + r + 2] * mf[m + 6] + nf[i + r + 3];
    out.push([+at(0).toFixed(1), +at(8).toFixed(1)]);
  }
  return out;
}

const parts = {
  // The fall is a sheet collision.mjs makes; the cranes fly (meta.ts finds them by the clock).
  "fact:0": { meshes: [] },
  "abode-cranes": { meshes: [] },
  "summit-cranes": { meshes: [] },
  "fact:1": { meshes: ["cherry-gate", "sprig-*", "paper-lantern"] },
};
// The relics ride the forge's qi wheel; the page knows where each is (src/stage/scene/relics.ts).
for (const id of ["dispatchai", "talktuahbank", "sentinelai", "adapted", "soundsearch", "vocalyze", "tft", "slugmeditate", "splatnft", "swarmaid", "slugloop"]) parts[`project:${id}`] = { meshes: [] };
for (let i = 0; i < 7; i++) parts[`role:${i}`] = { meshes: [`role${i}`] };
// A stele is its slab (row i is skill group i), with the turtle under it and the crown on it.
for (let i = 0; i < 5; i++) {
  const extra = i === 1 ? ["steles.tokens"] : [];
  parts[`skills:${i}`] = {
    meshes: [`steles.slab${i}*`, "steles.turtle*", "steles.crown*", ...extra],
    stands: [...places("steles-stones.spk", new RegExp(`^steles\\.slab${i}`)), ...(i === 1 ? places("steles-house.spk", /^steles\.tokens$/) : [])],
  };
}

// Each of the three pavilions over the arena is the judges', the notice wall is the mission hall's, and the room behind
// the round door is the abode's.
const also = {
  "arena-judges": { meshes: ["arena.hall*", "arena.bracket", "pan5.*", "tile5b.*", "drip5", "disc5b", "beast5.*"], at: places("arena-judges.spk", /^arena\.hallknob$/), within: 9 },
  mission: { meshes: ["wall.*", "wing.*", "slip.*"] },
  abode: { meshes: ["room", "roomfloor", "roomlantern", "shelf*", "screen", "bed", "desk", "cushion", "stove", "picture", "leaf*", "lining", "lintel", "sill*", "wedge*"].map((n) => `abode.${n}`) },
};

const file = path.join(dir, "meta.json");
const meta = JSON.parse(fs.readFileSync(file, "utf8"));
for (const h of meta.hotspots) Object.assign(h, parts[h.id], also[h.id] && { also: also[h.id] });
fs.writeFileSync(file, JSON.stringify(meta, null, 1) + "\n");
console.log(`${file}: meshes named for ${Object.keys(parts).length} hotspots`);
