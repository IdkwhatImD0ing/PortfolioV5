// Goes once round with the forge's qi wheel (src/stage/scene/movers.ts, WHEEL) and measures it.
//
//   node scripts/stage/wheel-check.mjs [scene folder]      after collision.mjs
//
// Are the relics' boxes in src/stage/scene/relics.ts still the size of what lies in forge-relics.spk? How near does any of
// them come to a wall, a roof, the ding or its neighbour? Seen from the stop, how long is each hidden behind another?
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { readPack } from "./pack-lib.mjs";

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
const load = (f) => import(pathToFileURL(path.resolve(f)).href);
const { MOVERS, WHEEL } = await load("src/stage/scene/movers.ts");
const { relicBox, RELICS, rideOf } = await load("src/stage/scene/relics.ts");
const { Collision } = await load("src/lib/sect/collision.ts");

const dir = process.argv[2] ?? "public/sect/stage";
const bad = [];

// ---- the boxes against the pack
const p = readPack(path.join(dir, "forge-relics.spk"));
const [meshes, inst, verts] = ["meshes", "instances", "vertices"].map(p.words);
const [mf, nf] = [new Float32Array(meshes.buffer), new Float32Array(inst.buffer)];
for (const r of RELICS) {
  const [a, b] = [(r.yaw * Math.PI) / 180, (r.pitch * Math.PI) / 180];
  const axes = [[Math.cos(a), 0, -Math.sin(a)], [Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)], [Math.sin(a) * Math.cos(b), -Math.sin(b), Math.cos(a) * Math.cos(b)]];
  const at = rideOf(r).at;
  const [lo, hi] = [[9e9, 9e9, 9e9], [-9e9, -9e9, -9e9]];
  for (let i = 0; i < inst.length; i += 20) {
    if (!(nf[i + 19] > 0) || !MOVERS[nf[i + 19] - 1].name.startsWith(`forge-${r.id}`)) continue;
    const m = inst[i + 12] * 44;
    const end = m + 44 < meshes.length ? meshes[m + 58] : verts.length / 6;
    for (let v = meshes[m + 14]; v < end; v++) {
      const q = [verts[v * 6] & 0xffff, verts[v * 6] >>> 16, verts[v * 6 + 1] & 0xffff].map((x, k) => mf[m + k] + mf[m + 3] * x);
      const w = [0, 4, 8].map((k, j) => nf[i + k] * q[0] + nf[i + k + 1] * q[1] + nf[i + k + 2] * q[2] + nf[i + k + 3] - at[j]);
      axes.forEach((x, k) => {
        const s = x[0] * w[0] + x[1] * w[1] + x[2] * w[2];
        lo[k] = Math.min(lo[k], s);
        hi[k] = Math.max(hi[k], s);
      });
    }
  }
  const off = Math.max(...[0, 1, 2].flatMap((k) => [r.low[k] - lo[k], hi[k] - r.high[k]]));
  if (off > 0.6) bad.push(`${r.id} sticks ${off.toFixed(1)} m out of its box: low ${lo.map((v) => v.toFixed(2))}, high ${hi.map((v) => v.toFixed(2))}`);
}

// ---- one turn
const bytes = fs.readFileSync(path.join(dir, "collision.bin"));
const col = new Collision(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const corners = [];
for (let t = 0; t < col.triangles; t++) {
  if (col.owner[t] && col.ids[col.owner[t] - 1].startsWith("project:")) continue;
  const c = [0, 1, 2].map((k) => [0, 1, 2].map((j) => col.points[col.corners[t * 3 + k] * 3 + j]));
  if (!c.some((q) => Math.hypot(q[0] - WHEEL.at[0], q[2] - WHEEL.at[2]) < WHEEL.radius + 12)) continue;
  // Enough points of it to feel it: corners, edges, middle.
  const n = Math.min(12, Math.ceil(Math.max(Math.hypot(...c[1].map((v, k) => v - c[0][k])), Math.hypot(...c[2].map((v, k) => v - c[0][k]))) / 0.7));
  for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) corners.push(c[0].map((x, k) => x + ((c[1][k] - x) * u) / n + ((c[2][k] - x) * v) / n));
}
const eye = JSON.parse(fs.readFileSync(path.join(dir, "camera.json"), "utf8")).frames.find((f) => f.f === 352).p;
const gap = (a, b) => Math.hypot(...a.center.map((v, k) => Math.max(0, Math.abs(v - b.center[k]) - (a.size[k] + b.size[k]) / 2)));
const onSky = (b) => {
  const d = b.center.map((v, k) => v - eye[k]);
  const far = Math.hypot(d[0], d[2]);
  return { x: Math.atan2(d[0], -d[2]), y: Math.atan2(d[1], far), w: Math.min(b.size[0], b.size[2] * 1.4) / 2 / far, h: b.size[1] / 2 / far, far };
};
const N = 180;
const stats = new Map(RELICS.map((r) => [r.id, { wall: 9e9, near: 9e9, hidden: 0, run: 0, longest: 0 }]));
for (let i = 0; i < N; i++) {
  const now = RELICS.map((r) => ({ r, box: relicBox(r, (i / N) * WHEEL.period) }));
  for (const { r, box } of now) {
    const s = stats.get(r.id);
    for (const q of corners) s.wall = Math.min(s.wall, gap(box, { center: q, size: [0, 0, 0] }));
    const me = onSky(box);
    let hides = 0;
    for (const o of now) {
      if (o.r === r) continue;
      s.near = Math.min(s.near, gap(box, o.box));
      const it = onSky(o.box);
      if (it.far > me.far) continue;
      const [w, h] = [Math.min(me.x + me.w, it.x + it.w) - Math.max(me.x - me.w, it.x - it.w), Math.min(me.y + me.h, it.y + it.h) - Math.max(me.y - me.h, it.y - it.h)];
      if (w > 0 && h > 0) hides += (w * h) / (4 * me.w * me.h);
    }
    s.hidden += Math.min(1, hides) / N;
    s.run = hides > 0.5 ? s.run + 1 : 0;
    s.longest = Math.max(s.longest, s.run);
  }
}
for (const [id, s] of stats) {
  const longest = (s.longest / N) * WHEEL.period;
  console.log(`${id.padEnd(14)} nearest wall ${s.wall.toFixed(1)} m, nearest relic ${s.near.toFixed(1)} m, ${Math.round(s.hidden * 100)}% hidden over a turn, half hidden for ${longest.toFixed(1)} s at most`);
  if (s.wall < 0.3 || s.near < 0.2) bad.push(`${id} touches something`);
  if (longest > 6) bad.push(`${id} is hidden too long`);
}
console.log(bad.length ? bad.join("\n") : "the wheel goes round clear of everything");
process.exitCode = bad.length ? 1 : 0;
