// The first stretch's trees after the first stretch. Some of them stood on mountains that make way for the later stops
// (rock-range-back takes over at frame 262): from there on they would hang in the air. This gives those an end frame and
// touches nothing else, so frames 27 to 217 stay what they were.
//
//   node scripts/stage/plants/afterwards.mjs <plants-all.spk> <out.spk>
import fs from "node:fs";
import { gzipSync } from "node:zlib";
import { readPack, savePack } from "../pack-lib.mjs";
import { BACK_FROM, FIRST_UNTIL } from "../../../src/stage/scene/layout.ts";
import { holds } from "./stops.mjs";

const [from, to] = process.argv.slice(2);
const pack = readPack(from);
const words = pack.words("instances").slice();
const F = new Float32Array(words.buffer);
const names = pack.head.meshes.map((m) => m.name);
const TREE = /^(hero|mid|cliff|cherry)/;
const PART = /^(fan|long|small|round-[ab]|thin|bare|sprig)/;
const all = [];
for (let i = 0; i < words.length; i += 20) all.push({ i, name: names[words[i + 12]], p: [F[i + 3], F[i + 7] + 0.15, F[i + 11]], last: words[i + 15] >>> 16, held: false });
const late = all.filter((r) => r.last > 330);
const own = late.filter((r) => !PART.test(r.name) || /round-tree/.test(r.name));
holds(own, /^(rock-(first|later|far|range|range-back|forge)\.|gate|terrace|bridge)/, 330, 1.5);
const trees = own.filter((r) => TREE.test(r.name));
let n = 0;
/** The old forge mountain and the ridge tower go at frame 205, the others when their backs take over. */
const gone = ([x, , z]) => (Math.hypot(x - 115, z + 335) < 112 || Math.hypot(x - 56, z + 252) < 48 ? FIRST_UNTIL : BACK_FROM.all - 1);
const end = (r) => {
  words[r.i + 15] = ((words[r.i + 15] & 65535) | (gone(r.p) << 16)) >>> 0;
  n++;
};
for (const r of own) if (!r.held) end(r);
const lost = trees.filter((r) => !r.held);
console.log(`${lost.length} of ${trees.length} trees and ${own.filter((r) => !r.held).length - lost.length} other plants have nothing under them from frame 330 on`);
for (const t of lost) console.log(" ", t.name, t.p.map((v) => v.toFixed(0)).join(" "));
for (const r of late) {
  if (own.includes(r)) continue;
  // A bough end belongs to the tree whose foot is nearest, seen from a little over it.
  let best = trees[0];
  let near = 1e9;
  for (const t of trees) {
    const d = Math.hypot(t.p[0] - r.p[0], t.p[1] + 2.5 - r.p[1], t.p[2] - r.p[2]);
    if (d < near) [near, best] = [d, t];
  }
  if (!best.held) end(r);
}
const e = savePack(to, pack.head, { ...pack.sections, instances: words });
fs.writeFileSync(to, gzipSync(fs.readFileSync(to), { level: 9 }));
console.log(`${n} placings now end at frame ${FIRST_UNTIL} or ${BACK_FROM.all - 1}; ${to} ${(fs.statSync(to).size / 1e6).toFixed(2)} MB`, e.counts.instances);
