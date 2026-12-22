// Repack unmodified 1k Poly Haven JPG maps from a local directory. See docs/scene/field-notes.md.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const input = process.argv[2];
if (!input) throw new Error("Pass the directory containing the 1k source maps");
const size = 1024;
async function read(stem, channel = null) {
  const map = sharp(join(input, stem + "_1k.jpg")).resize(size, size);
  const data = await (channel === null ? map.greyscale() : map.extractChannel(channel)).raw().toBuffer();
  return Float32Array.from(data, n => n / 255);
}
// Centre log reflectance, so 0.5 is neutral even after mip filtering.
function relative(data, gain) {
  const log = data.map(n => Math.log2(Math.max(.035, n)));
  const mean = log.reduce((a,b) => a+b, 0) / log.length;
  return log.map(n => .5 + gain * (n-mean));
}
async function pack(name, channels) {
  const bytes = Buffer.alloc(size * size * 3);
  channels.forEach((c, i) => c.forEach((v,j) => { bytes[j*3+i] = Math.round(255*Math.max(0,Math.min(1,v))); }));
  const out = await sharp(bytes, {raw:{width:size,height:size,channels:3}}).webp({quality:94,smartSubsample:true}).toBuffer();
  await writeFile(new URL("../public/sect/fx/" + name + ".webp", import.meta.url), out);
  console.log(name, out.length, createHash("sha256").update(out).digest("hex").slice(0,12));
}
const rock = relative(await read("rock_face_03_diff"), .49);
const grit = relative(await read("rock_face_03_rough"), .5);
const grain = relative(await read("wood_table_001_diff"), .37);
const polish = relative(await read("wood_table_001_rough"), .54);
await pack("jointed-stone", [rock, await read("rock_face_03_nor_gl",0), await read("rock_face_03_nor_gl",1)]);
await pack("joinery", [rock.map((n,i) => n*.82+grit[i]*.18), grain, polish]);
