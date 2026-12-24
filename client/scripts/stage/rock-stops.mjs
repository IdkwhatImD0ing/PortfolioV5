// Makes the mountains of the nine later stops and the country between them, with the same stone as rock.mjs, and
// writes public/sect/stage/rock-<stop>.spk, rock-range*.spk, height.bin and roots.json.
//
//   node scripts/stage/rock-stops.mjs [--rough 2] [--only arena-rock,forge-rock] [--packs forge,arena] [--no-extras]
//
//   --rough N     cells N times as large and errors to match, for a quick look
//   --pixels N    how far a surface may move, in pixels of a 1440-line screen at its closest approach
//   --only LIST   make these again and leave the others as they were last made (node_modules/.rock-cache)
//   --packs LIST  write only these packs
//   --no-extras   leave height.bin and roots.json
//   --check       only say how near the rock comes to the flight, and who stands in the sun at the holds
//
// scripts/stage/rock/stops.mjs says what stands at the stops, rock/range.mjs what stands between them.
import "./box.mjs";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { IDENTITY, INSTANCE, writePack } from "./pack-lib.mjs";
import { allBodies, packBodies } from "./rock/bodies.mjs";
import { hire } from "./rock/crew.mjs";
import { check } from "./rock/check.mjs";
import { extras } from "./rock/extras.mjs";
import { openGpu } from "./rock/gpu.mjs";
import { WAYS, betweenBodies, family, place } from "./rock/range.mjs";
import { islandBodies, keepWay, lavaRibbons, stopBodies } from "./rock/stops.mjs";

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
const has = (n) => process.argv.includes(`--${n}`);
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
const t0 = Date.now();
const say = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`, ...x);
const rough = Number(arg("rough", "1"));
const OUT = arg("out", "public/sect/stage");
const CACHE = "node_modules/.rock-cache";
const PIXELS = Number(arg("pixels", "8.4")) * rough;
const only = arg("only", "").split(",").filter(Boolean);
const packs = arg("packs", "").split(",").filter(Boolean);
fs.mkdirSync(CACHE, { recursive: true });

const { BACK_FROM, SHOWS_FROM } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const { materialId } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
const camera = JSON.parse(fs.readFileSync("public/sect/stage/camera.json", "utf8")).frames;
/** Points and the way the camera looks there, six numbers each. */
const places = [];
for (let f = 90; f <= 1729; f += 3) {
  const { p, q } = camera[f - 1];
  const [x, y, z, w] = q;
  places.push(...p, -2 * (x * z + w * y), -2 * (y * z - w * x), 2 * (x * x + y * y) - 1);
}
const PLACES = Float32Array.from(places);
/** The later flight, for the backs of the first stretch's mountains. */
const LATE = PLACES.slice(Math.floor((BACK_FROM.all - 90) / 3) * 6);

if (has("check")) {
  await check({ stage: OUT, camera, say });
  process.exit(0);
}

const first = allBodies();
const FINER = { "range-2-9": 286, "range-3-3": 717 };
const mine = [...stopBodies(), ...betweenBodies(), ...islandBodies(), ...family()];
// Where a way leaves a stop the rock under it stays as its builder found it.
for (const b of mine) if (b.story && !b.near) for (const w of WAYS) b.cuts.push(keepWay([w.from[0], w.from[1] - w.under, w.from[2]], [w.to[0], w.to[1] - w.under, w.to[2]], 10, 10));
const list = [...first, ...mine];
const data = packBodies(list, rough);
const field = Buffer.concat(["field.wgsl", "mesh.wgsl"].map((f) => fs.readFileSync(`scripts/stage/rock/${f}`)));
const gpu = await openGpu();
const crew = hire(new URL("./rock/finish.mjs", import.meta.url), 12);
let failed = false;
try {
  for (const k of ["bodies", "prims", "cuts", "reach"]) gpu.give(k, data[k]);
  await gpu.call("setup");
  const away = (b, from = b.back ? LATE : PLACES) => {
    let best = Infinity;
    for (let i = 0; i < from.length; i += 6) best = Math.min(best, Math.hypot(...[0, 1, 2].map((k) => Math.max(b.box[0][k] - from[i + k], 0, from[i + k] - b.box[1][k]))));
    return best;
  };

  // Every body, shaped and thinned to what the flight can see of it.
  const backs = first.filter((b) => b.group === "near" && !b.until).map((b) => ({ body: { ...b, id: `back-${b.id}`, stop: "range-back", back: true, range: [BACK_FROM[b.id] ?? BACK_FROM.all, 65535], fine: b.ground ? 1 : 1.4, cell: Math.max(b.cell, 0.5) }, who: list.indexOf(b) }));
  // The first stretch's far ranges are cut for its own pictures. Two of them stay on the skyline after it, in full view: a
  // finer make takes over (their old one ends at 217, FAR_UNTIL in rock/bodies.mjs).
  const finer = first.filter((b) => FINER[b.id]).map((b) => ({ body: { ...b, id: `finer-${b.id}`, stop: "range-back", back: true, finer: true, range: [218, FINER[b.id]], fine: b.fine * (b.id === "range-3-3" ? 0.35 : 0.7) }, who: list.indexOf(b) }));
  const parts = [...mine.map((b) => ({ body: b, who: list.indexOf(b) })), ...backs, ...finer];
  const running = [];
  for (const p of parts) {
    const b = p.body;
    const cell = b.cell * rough;
    const { box, ...plain } = b;
    const soil = b.masses.filter((m) => m.soil).map((m) => list.find((x) => x.id === m.soil));
    const rock = b.ground ? list.filter((x) => x.masses.some((m) => m.soil === b.id.replace("back-", ""))) : [];
    const key = createHash("sha1").update(field).update(JSON.stringify([plain, [...soil, ...rock].map((s) => ({ ...s, box: 0 })), cell, PIXELS, 4])).digest("hex").slice(0, 16);
    const stem = `${CACHE}/${b.id}@`;
    const last = () => {
      const all = fs.readdirSync(CACHE).filter((f) => f.startsWith(`${b.id}@`) && f.endsWith(".0"));
      all.sort((x, y) => fs.statSync(`${CACHE}/${y}`).mtimeMs - fs.statSync(`${CACHE}/${x}`).mtimeMs);
      return all[0]?.slice(b.id.length + 1, -2);
    };
    const from = fs.existsSync(`${stem}${key}.0`) ? key : only.length && !only.includes(b.id) ? last() : null;
    if (from) {
      p.mesh = readMesh(`${stem}${from}.0`);
      continue;
    }
    const grid = [0, 1, 2].map((k) => Math.ceil((box[1][k] - box[0][k]) / cell));
    const t = Date.now();
    const r = await gpu.call("mesh", { body: p.who, low: box[0], cell, grid, key: b.id });
    if (r.over) say(`  ${b.id}: ${r.over} bricks overflowed`);
    const points = gpu.take(`${b.id}-points`, Float32Array);
    const quads = gpu.take(`${b.id}-quads`, Uint32Array);
    const ms = Date.now() - t;
    // A member of the family is thinned for the distance its nearest copy stands at.
    const near = b.near;
    const acts = [{ places: b.back ? LATE : PLACES, pixels: PIXELS * b.fine, flat: near ? near * 0.000425 * PIXELS * b.fine : 0, aside: 2.4, size: near ? 40 : Math.min(500, Math.max(24, away(b) * 0.35)) * Math.sqrt(rough) }];
    running.push(
      crew.do("body", { points, quads, acts, rounds: 3, foot: box[0][1] + cell * 3, small: b.ground ? 200 : 0 }).then((m) => {
        p.mesh = m.meshes[0];
        for (const d of p.mesh.dropped) say(`  ${b.id}: a piece that touched nothing is gone, ${d.triangles} triangles at ${d.at.join(" ")}`);
        writeMesh(`${stem}${key}.0`, p.mesh);
        say(`${b.id}: ${grid.join("x")} in ${r.bricks} bricks ${ms} ms, ${(m.before / 1e3).toFixed(0)}k -> ${(p.mesh.I.length / 3e3).toFixed(1)}k triangles`);
      }),
    );
    while (running.length > 14) await running.shift();
  }
  await Promise.all(running);
  const fire = parts.find((p) => p.body.id === "icefire-fire");
  parts.push({ body: { ...fire.body, id: "icefire-lava" }, who: fire.who, ...lavaRibbons(fire.body, fire.mesh) });

  let points = 0;
  let corners = 0;
  for (const p of parts) {
    p.v0 = points;
    p.i0 = corners;
    points += p.mesh.P.length / 3;
    corners += p.mesh.I.length;
  }
  const heap = { P: new Float32Array(points * 3), N: new Float32Array(points * 3), I: new Uint32Array(corners), who: new Uint32Array(points), masks: new Uint8Array(points * 4), tint: new Uint8Array(points * 4).fill(128), soil: new Uint8Array(points), seen: new Uint8Array(corners / 3) };
  const { P, N, I, who, masks, tint, soil, seen } = heap;
  for (const p of parts) {
    P.set(p.mesh.P, p.v0 * 3);
    N.set(p.mesh.N, p.v0 * 3);
    who.fill(p.who, p.v0, p.v0 + p.mesh.P.length / 3);
    for (let k = 0; k < p.mesh.I.length; k++) I[p.i0 + k] = p.mesh.I[k] + p.v0;
  }
  const q = (x) => Math.round((x * 0.5 + 0.5) * 1023);
  const weather = async (ask, onlySoil) => {
    const verts = new Float32Array(ask.length * 4);
    const packed = new Uint32Array(verts.buffer);
    ask.forEach((v, i) => {
      for (let k = 0; k < 3; k++) verts[i * 4 + k] = P[v * 3 + k];
      packed[i * 4 + 3] = (q(N[v * 3]) | (q(N[v * 3 + 1]) << 10) | (q(N[v * 3 + 2]) << 20)) >>> 0;
    });
    gpu.give("w-verts", verts);
    gpu.give("w-who", ask.map((v) => who[v]));
    await gpu.call("masks", { key: "w", onlySoil });
    return gpu.take("w-masks", Uint32Array);
  };
  // A sheet of soil over a gap would hang there like cloth.
  for (const p of parts.filter((x) => x.body.ground)) {
    const n = p.mesh.P.length / 3;
    const held = await weather(Uint32Array.from({ length: n }, (_, i) => p.v0 + i), true);
    const m = p.mesh.I;
    for (let k = 0; k < m.length; k += 3) if (!held[m[k] * 4 + 2] && !held[m[k + 1] * 4 + 2] && !held[m[k + 2] * 4 + 2]) I[p.i0 + k + 1] = I[p.i0 + k + 2] = I[p.i0 + k];
  }
  // Which triangles ever show, looking all the way round from every place of the flight. The family is turned every
  // way and keeps all of its own.
  gpu.give("all-pos", P);
  const look = async (cast, from, to = 1729) => {
    const idx = new Uint32Array(cast.reduce((s, p) => s + p.mesh.I.length, 0));
    let at = 0;
    for (const p of cast) {
      idx.set(I.subarray(p.i0, p.i0 + p.mesh.I.length), at);
      p.at = at / 3;
      at += p.mesh.I.length;
    }
    gpu.give("all-idx", idx);
    const along = [];
    for (let f = from; f <= to; f += 4) along.push(camera[f - 1].p);
    await gpu.call("see", { key: "all", places: along, size: 1536 });
    const bits = gpu.take("all-seen", Uint32Array);
    for (const p of cast) for (let t = 0; t < p.mesh.I.length / 3; t++) if ((bits[(p.at + t) >> 5] >>> ((p.at + t) & 31)) & 1) seen[p.i0 / 3 + t] = 1;
  };
  // A mountain that is not there yet hides nothing.
  const since = (p) => Math.max(190, p.body.range?.[0] ?? SHOWS_FROM[p.body.stop] ?? 0);
  const fixed = parts.filter((p) => !p.body.near && !p.body.ghost && !p.body.back);
  const starts = [...new Set(fixed.map(since))].sort((a, b) => a - b);
  for (const [i, f] of starts.entries()) await look(fixed.filter((p) => since(p) <= f), f, (starts[i + 1] ?? 1730) - 1);
  await look(parts.filter((p) => p.body.back && !p.body.finer), BACK_FROM.all);
  await look(parts.filter((p) => p.body.finer), 218, 720);
  for (const p of parts) if (p.body.near || p.body.ghost) seen.fill(1, p.i0 / 3, (p.i0 + p.mesh.I.length) / 3);
  const mark = new Uint8Array(points);
  for (let ring = 0; ring < 2; ring++) {
    for (let t = 0; t < seen.length; t++) if (seen[t]) mark[I[t * 3]] = mark[I[t * 3 + 1]] = mark[I[t * 3 + 2]] = 1;
    for (let t = 0; t < seen.length; t++) if (I[t * 3] !== I[t * 3 + 1] && (mark[I[t * 3]] || mark[I[t * 3 + 1]] || mark[I[t * 3 + 2]])) seen[t] = 1;
  }
  say(`${(seen.length / 1e6).toFixed(2)}M triangles thinned, ${(seen.reduce((s, x) => s + x, 0) / 1e6).toFixed(2)}M show`);

  // Weather at every point that shows.
  const used = new Uint8Array(points);
  for (let t = 0; t < seen.length; t++) if (seen[t]) used[I[t * 3]] = used[I[t * 3 + 1]] = used[I[t * 3 + 2]] = 1;
  const ask = Uint32Array.from({ length: used.reduce((s, x) => s + x, 0) });
  for (let i = 0, k = 0; i < points; i++) if (used[i]) ask[k++] = i;
  const made = await weather(ask, false);
  ask.forEach((v, i) => {
    for (let k = 0; k < 4; k++) masks[v * 4 + k] = (made[i * 4] >>> (k * 8)) & 255;
    for (let k = 0; k < 4; k++) tint[v * 4 + k] = (made[i * 4 + 1] >>> (k * 8)) & 255;
    // The later mountains are drawn with a sharper stone (crag in materials.ts): their grain carries 64 more.
    if (list[who[v]].material === "cliff") tint[v * 4 + 3] |= 64;
    soil[v] = materialId(list[who[v]].material);
    // Ice carries no turf, and lichen no fresh lava.
    if (list[who[v]].material === "marble" || list[who[v]].material === "basalt") masks[v * 4 + 2] = 0;
  });
  // The lava in the seams: hottest at the mouth.
  for (const p of parts.filter((x) => x.heat))
    p.heat.forEach((h, i) => {
      masks.fill(0, (p.v0 + i) * 4, (p.v0 + i) * 4 + 4);
      masks[(p.v0 + i) * 4] = 255;
      tint.fill(Math.round(h * 255), (p.v0 + i) * 4, (p.v0 + i) * 4 + 3);
      soil[p.v0 + i] = materialId("molten");
    });
  say(`${ask.length} points weathered`);

  const jobs = [];
  for (const p of parts) {
    const b = p.body;
    if (b.ghost) {
      jobs.push(crew.do("shade", { name: b.id, P: p.mesh.P, I: p.mesh.I, error: 1.2 }).then((mesh) => [{ mesh, part: p, shadow: true }]));
      continue;
    }
    const d = b.near ?? away(b);
    const step = 2 ** Math.round(Math.log2(Math.min(0.5, Math.max(1 / 128, d * 0.0003))));
    const shows = [];
    const hidden = [];
    for (let k = 0; k < p.mesh.I.length; k += 3) (seen[(p.i0 + k) / 3] ? shows : hidden).push(p.mesh.I[k], p.mesh.I[k + 1], p.mesh.I[k + 2]);
    if (!shows.length) continue;
    const n = p.mesh.P.length / 3;
    const of = (a, k) => a.slice(p.v0 * k, (p.v0 + n) * k);
    // Members of the family stand round their own origin, foot at 0.
    const pos = b.near ? p.mesh.P.map((v, i) => v - b.origin[i % 3]) : p.mesh.P;
    const size = b.near ? b.pieces ?? 70 : Math.min(400, Math.max(30, d * 0.45)) * (rough > 1 ? 1.4 : 1);
    jobs.push(
      crew.do("pieces", { name: b.id, P: pos, I: Uint32Array.from(shows), masks: of(masks, 4), tint: of(tint, 4), material: of(soil, 1), step, size, levels: 4 }).then((meshes) => meshes.map((mesh) => ({ mesh, part: p, shadow: false }))),
    );
    if (hidden.length > 60 && !b.ground) jobs.push(crew.do("shade", { name: `${b.id}-shade`, P: p.mesh.P, I: Uint32Array.from(hidden), error: 2.4 }).then((mesh) => (mesh ? [{ mesh, part: p, shadow: true }] : [])));
  }
  const pieces = (await Promise.all(jobs)).flat();
  fs.mkdirSync(OUT, { recursive: true });
  const copies = place({ camera, say });
  const names = [...new Set(parts.map((p) => p.body.stop))];
  let all = 0;
  let tris = 0;
  for (const name of names) {
    const own = pieces.filter((x) => x.part.body.stop === name);
    const file = `rock-${name}`;
    const flags = (x) => INSTANCE.castShadow | (x.shadow ? INSTANCE.shadowOnly : 0);
    const inst = own.flatMap((x, i) => {
      if (!x.part.body.near) return [{ mesh: i, matrix: IDENTITY, flags: flags(x), range: x.part.body.range }];
      return copies.filter((c) => c.kind === x.part.body.id).map((c) => ({ mesh: i, matrix: c.matrix, flags: flags(x), tint: c.tint, range: c.range }));
    });
    const count = own.reduce((s, x) => s + x.mesh.lods[0].tris, 0);
    tris += count;
    // The Ice-Fire Island has its own maker (rock-island.mjs). Here its old shape only stands in for the height map.
    if (name === "range-icefire") continue;
    if (packs.length && !packs.includes(name)) continue;
    const to = path.join(OUT, `${file}.spk`);
    const e = writePack(to, own.map((x) => x.mesh), inst);
    // As it goes out: a seventh smaller.
    fs.writeFileSync(to, gzipSync(fs.readFileSync(to), { level: 9 }));
    e.bytes = fs.statSync(to).size;
    fs.writeFileSync(path.join(OUT, `${file}.meta.json`), JSON.stringify({ first: false }));
    all += e.bytes;
    say(`${file}: ${own.length} pieces, ${inst.length} placed, ${(count / 1e3).toFixed(0)}k triangles at full detail, ${(e.counts.tris / 1e3).toFixed(0)}k with all levels, ${(e.bytes / 1e6).toFixed(2)} MB`);
  }
  say(`${(all / 1e6).toFixed(2)} MB written, ${(tris / 1e6).toFixed(2)}M triangles at full detail`);
  if (!has("no-extras")) await extras({ gpu, list, OUT, say, copies, parts, ...heap });
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await gpu.close();
  await crew.leave();
}
process.exit(failed ? 1 : 0);

function writeMesh(file, { P, N, I }) {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(P.length / 3, 0);
  head.writeUInt32LE(I.length, 4);
  fs.writeFileSync(file, Buffer.concat([head, ...[P, N, I].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))]));
}
function readMesh(file) {
  const raw = fs.readFileSync(file);
  const n = raw.readUInt32LE(0);
  const m = raw.readUInt32LE(4);
  const at = (o, bytes, T) => new T(raw.buffer.slice(raw.byteOffset + o, raw.byteOffset + o + bytes));
  return { P: at(8, n * 12, Float32Array), N: at(8 + n * 12, n * 12, Float32Array), I: at(8 + n * 24, m * 4, Uint32Array) };
}
