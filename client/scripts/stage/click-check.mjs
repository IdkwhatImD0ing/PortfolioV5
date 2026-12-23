// Is every hotspot still under the pointer? From the hold of its stop, a ray at the middle of each thing and at
// the parts of its own shape, and what answers. A hotspot no ray reaches is a MISS (exit code 1).
//
//   node scripts/stage/click-check.mjs [scene folder]      after collision.mjs
//
// The stop is looked at as a whole: what stands behind the visitor, or off the picture, counts too. The relics on the
// forge's wheel are asked for as the page asks (src/stage/scene/meta.ts), at twelve moments of a turn.
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const dir = process.argv[2] ?? "public/sect/stage";
const { Collision } = await import(pathToFileURL(path.resolve("src/lib/sect/collision.ts")).href);
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
const meta = read("meta.json");
const camera = read("camera.json");
const bytes = fs.readFileSync(path.join(dir, "collision.bin"));
const col = new Collision(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
// The page's own files import one another the way its bundler does.
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) return next(pathToFileURL(path.resolve("src", `${spec.slice(2)}.ts`)).href, ctx);
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith(".")) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const { createSolids } = await import(pathToFileURL(path.resolve("src/stage/scene/meta.ts")).href);
const { relicBox, RELICS } = await import(pathToFileURL(path.resolve("src/stage/scene/relics.ts")).href);
const { WHEEL } = await import(pathToFileURL(path.resolve("src/stage/scene/movers.ts")).href);
/** Answered without a shape: birds by the clock (scene/meta.ts), the moon in the sky, the relics (below). */
const SHAPELESS = new Set(["abode-cranes", "summit-cranes", "moon", ...RELICS.map((r) => `project:${r.id}`)]);

const toward = (o, p) => {
  const d = p.map((v, k) => v - o[k]);
  const l = Math.hypot(...d);
  return { dir: d.map((v) => v / l), l };
};
/** The middles of the triangles a hotspot owns. */
const own = new Map(col.ids.map((id) => [id, []]));
for (let t = 0; t < col.triangles; t++) {
  const o = col.owner[t];
  if (!o) continue;
  own.get(col.ids[o - 1]).push([0, 1, 2].map((k) => (col.points[col.corners[t * 3] * 3 + k] + col.points[col.corners[t * 3 + 1] * 3 + k] + col.points[col.corners[t * 3 + 2] * 3 + k]) / 3));
}

const misses = [];
for (const h of meta.hotspots) {
  if (SHAPELESS.has(h.id)) continue;
  const hold = camera.holds.find((x) => x.id === h.area);
  const eye = camera.frames.find((f) => f.f === hold.frame).p;
  const ask = (p) => col.raycast(eye, toward(eye, p).dir);
  const name = (hit) => (hit ? (hit.id ?? "scenery") : "sky");
  const middle = ask(h.center);
  const parts = own.get(h.id) ?? [];
  const sample = parts.filter((_, i) => i % Math.max(1, Math.floor(parts.length / 300)) === 0);
  const seen = {};
  for (const p of sample) {
    const n = name(ask(p));
    seen[n] = (seen[n] ?? 0) + 1;
  }
  const share = sample.length ? Math.round(((seen[h.id] ?? 0) / sample.length) * 100) : 0;
  const blocks = Object.entries(seen).filter(([n]) => n !== h.id).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, c]) => `${n} ${Math.round((c / sample.length) * 100)}%`);
  if (!share) misses.push(h.id);
  console.log(`${share ? "ok  " : "MISS"} ${h.id.padEnd(22)} at ${String(hold.frame).padStart(4)}: middle -> ${name(middle).padEnd(20)} own shape seen ${String(share).padStart(3)}%${blocks.length ? `, else ${blocks.join(", ")}` : ""}`);
}
{
  const eye = camera.frames.find((f) => f.f === camera.holds.find((x) => x.id === "forge").frame).p;
  const now = { seconds: 0, wheel: 0, frame: 352, moonDir: [0, 1, 0] };
  const ray = createSolids(meta.hotspots, col, () => now);
  const N = 12;
  for (const r of RELICS) {
    const id = `project:${r.id}`;
    const other = {};
    let hits = 0;
    let moments = 0;
    for (let i = 0; i < N; i++) {
      now.wheel = (i * WHEEL.period) / N;
      const { center, size } = relicBox(r, now.wheel);
      // Its middle, and four places halfway out from it.
      const right = toward(eye, center).dir;
      const got = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.5], [0, -0.5]].filter(([u, v]) => {
        const w = Math.min(size[0], size[2]);
        const hit = ray(eye, toward(eye, [center[0] - (right[2] * u * w) / 2, center[1] + (v * size[1]) / 2, center[2] + (right[0] * u * w) / 2]).dir);
        if (hit?.id !== id) other[hit?.id ?? "scenery"] = (other[hit?.id ?? "scenery"] ?? 0) + 1;
        return hit?.id === id;
      }).length;
      hits += got;
      if (got) moments++;
    }
    const blocks = Object.entries(other).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, c]) => `${n} ${Math.round((c / N / 5) * 100)}%`);
    if (moments < N - 1) misses.push(id);
    console.log(`${moments < N - 1 ? "MISS" : "ok  "} ${id.padEnd(22)} on the wheel: reached at ${moments} of ${N} moments, ${Math.round((hits / N / 5) * 100)}% of the rays${blocks.length ? `, else ${blocks.join(", ")}` : ""}`);
  }
}
console.log(misses.length ? `${misses.length} hotspots no ray reaches: ${misses.join(", ")}` : "every hotspot with a shape can be reached from its hold");
process.exitCode = misses.length ? 1 : 0;
