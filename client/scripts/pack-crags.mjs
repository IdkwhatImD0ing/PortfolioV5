// Pack scanned material data for the gate and bridge. See docs/scene/foreground.md.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { writeFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const input = process.argv[2];
if (!input) throw new Error("Pass the directory of original Poly Haven 2k jpg maps");

async function pack(asset, name, size, quality) {
  const read = kind => sharp(resolve(input, asset + "_" + kind + "_2k.jpg"))
    .resize(size, size).removeAlpha().toColourspace("srgb").raw().toBuffer();
  const [albedo, ao, normal] = await Promise.all(["diff", "ao", "nor_gl"].map(read));
  const data = Buffer.alloc(size * size * 3);
  const byte = v => Math.round(255 * Math.max(0,Math.min(1,v)));
  const luma = i => .28*albedo[i] + .57*albedo[i+1] + .15*albedo[i+2];
  const log = i => Math.log2(Math.max(12,luma(i))) + 1.65 * (ao[i] / 255 - 1);
  let mean = 0;
  for (let i=0; i<data.length; i+=3) mean += log(i);
  mean /= size * size;
  // Green carries most of WebP's full-resolution luma. Centre the log of
  // diffuse reflectance and local cavity shadow so the coarse mips go neutral.
  for (let i=0; i<data.length; i+=3) {
    data[i+1] = byte(.5 + .294 * (log(i) - mean));
    if (asset === "mossy_rock") {
      data[i] = byte(.25 + (albedo[i+1] - albedo[i+2]) / 60);
      data[i+2] = ao[i];
    } else {
      data[i] = normal[i];
      data[i+2] = normal[i+1];
    }
  }
  const bytes = await sharp(data, {raw:{width:size,height:size,channels:3}})
    .webp({quality,smartSubsample:true}).toBuffer();
  await writeFile(new URL("../public/sect/fx/" + name + ".webp", import.meta.url), bytes);
  console.log(name,bytes.length,createHash("sha256").update(bytes).digest("hex").slice(0,12));
}

await pack("rock_face_04", "split-stone", 1024, 89);
await pack("mossy_rock", "lichen", 768, 88);
