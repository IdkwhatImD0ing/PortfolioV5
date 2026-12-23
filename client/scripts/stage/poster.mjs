/**
 * The stills behind the new scene's loading screen: its first view, a little wider than any screen shows it.
 * How they are cut is in src/lib/sect/opening.ts (POSTER, posterBox). Take them again when the gate's look changes.
 *   node scripts/stage/poster.mjs            the pictures come from the lab, the files go to public/sect/stage/poster/
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import { POSTER } from "../../src/lib/sect/opening.ts";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
/** flight-rig.ts PORTRAIT_SHIFT: how far a portrait screen lifts the picture. */
const SHIFT = 0.2;
const OUT = "public/sect/stage/poster";
const work = "out/shots/poster";
fs.mkdirSync(OUT, { recursive: true });
const deg = (t) => (Math.atan(t) * 360) / Math.PI;
const ty0 = Math.tan((POSTER.fovY * Math.PI) / 360);
const tall = 1 + 2 * SHIFT;
const views = [
  // Every landscape screen sees a centred piece of this one.
  { name: "landscape", w: 1640, h: 972, drawn: 972, fov: deg((ty0 * POSTER.refAspect) / POSTER.minAspect), limit: 80_000 },
  // The page draws a taller picture on a portrait screen and shows its lower part.
  { name: "portrait", w: 884, h: 1100, drawn: Math.round(1100 * tall), fov: deg(Math.tan((POSTER.maxFovY * Math.PI) / 360) * tall), limit: 60_000 },
];
for (const v of views) {
  const args = ["scripts/stage/lab.mjs", "--scene", "public/sect/stage", "--shots", String(POSTER.startFrame), "--fov", v.fov.toFixed(4)];
  execFileSync(process.execPath, [...args, "--size", `${v.w}x${v.drawn}`, "--out", work, "--label", v.name, ...(v.name === "portrait" ? ["--leave", "isle-dawn"] : [])], { stdio: "inherit" });
  const png = `${work}/${v.name}-f${POSTER.startFrame}.png`;
  const input = await sharp(png).removeAlpha().extract({ left: 0, top: v.drawn - v.h, width: v.w, height: v.h }).raw().toBuffer();
  let [lo, hi, best] = [1, 96, null];
  while (lo <= hi) {
    const quality = (lo + hi) >> 1;
    const data = await sharp(input, { raw: { width: v.w, height: v.h, channels: 3 } }).webp({ quality, effort: 5 }).toBuffer();
    if (data.length < v.limit) [lo, best] = [quality + 1, { data, quality }];
    else hi = quality - 1;
  }
  fs.writeFileSync(`${OUT}/${v.name}.webp`, best.data);
  console.log(v.name, best.data.length, "bytes, quality", best.quality);
}
