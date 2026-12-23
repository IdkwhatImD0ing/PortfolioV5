// Makes the mountains of the first stretch: shapes them on the graphics card, thins them to what the flight can see,
// and writes public/sect/stage/rock-first, -later, -far and -loose. rock-stops.mjs makes the later ones, and height.bin
// and roots.json for all of them: run it afterwards.
//
//   node scripts/stage/rock.mjs [--rough 2] [--only gate,needle] [--out public/sect/stage]
//
//   --rough N     cells N times as large and errors to match, for a quick look
//   --pixels N    how far a surface may move, in pixels of a 1440-line screen at its closest approach
//   --only LIST   leave the other mountains as they were last made (they come from node_modules/.rock-cache)
//
// scripts/stage/rock/bodies.mjs says what stands where; field.wgsl says what the stone is like.
import "./box.mjs";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { IDENTITY, INSTANCE, writePack } from "./pack-lib.mjs";
import { allBodies, packBodies } from "./rock/bodies.mjs";
import { hire } from "./rock/crew.mjs";
import { openGpu } from "./rock/gpu.mjs";
import { boulders, scatter } from "./rock/loose.mjs";

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
const t0 = Date.now();
const say = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`, ...x);
const rough = Number(arg("rough", "1"));
const OUT = arg("out", "public/sect/stage");
// Not under out/, so runs on the box neither send it nor bring it back.
const CACHE = "node_modules/.rock-cache";
const PIXELS = Number(arg("pixels", "2.5")) * rough;
fs.mkdirSync(CACHE, { recursive: true });

const { BACK_FROM, FIRST_UNTIL, PEAKS } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
/** Last frame a mountain of the first stretch stands: rock-stops.mjs makes its back for the later flight. */
const endOf = (b) => b.until ?? (b.group === "near" ? (BACK_FROM[b.id] ?? BACK_FROM.all) - 1 : 65535);
/** Stones on the tower that goes when the flight comes near go with it. */
const onRidgeTower = (m) => PEAKS.some((p) => p.id === "ridge-tower" && Math.hypot(m[3] - p.at[0], m[11] - p.at[1]) < p.radius + 20 && m[7] > 60);
const { materialId } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
const camera = JSON.parse(fs.readFileSync("public/sect/stage/camera.json", "utf8")).frames;
const along = (from, to, step) => {
  const out = [];
  for (let f = from; f <= to; f += step) out.push(camera[Math.round(f) - 1].p);
  return out;
};
/**
 * The near mountains are thinned twice, once for each act: what the visitor sees up to the court, and what he
 * sees from there on. Each copy is fine where its own act comes close and coarse where it stays away, so the
 * first download holds nothing that only matters later. The far ranges look the same from both.
 * `ease` lets an act be thinned a little harder to stay inside its share of the download.
 */
const TURN = 104;
const ACTS = [
  { name: "first", from: 24, to: TURN, range: [0, TURN], first: true, group: "near", ease: 1.15 },
  { name: "later", from: TURN, to: 262, range: [TURN, 65535], first: false, group: "near", ease: 1.5 },
  { name: "far", from: 24, to: 262, range: [0, 65535], first: true, group: "far", ease: 1.75 },
  { name: "loose", from: 24, to: 262, range: [0, 65535], first: true, group: "loose" },
];
/** Points and the way the camera looks there, six numbers each. */
for (const a of ACTS) {
  a.places = [];
  for (let f = a.from; f <= a.to; f += 3) {
    const { p, q } = camera[f - 1];
    const [x, y, z, w] = q;
    a.places.push(...p, -2 * (x * z + w * y), -2 * (y * z - w * x), 2 * (x * x + y * y) - 1);
  }
  a.places = Float32Array.from(a.places);
}

const list = [...allBodies(), ...boulders()];
const data = packBodies(list, rough);
const field = Buffer.concat(["field.wgsl", "mesh.wgsl"].map((f) => fs.readFileSync(`scripts/stage/rock/${f}`)));
const gpu = await openGpu();
const crew = hire(new URL("./rock/finish.mjs", import.meta.url), 5);
let failed = false;
try {
  for (const k of ["bodies", "prims", "cuts", "reach"]) gpu.give(k, data[k]);
  await gpu.call("setup");
  /** Metres from the box round a body to the nearest place of an act. */
  const away = (b, places) => {
    let best = Infinity;
    for (let i = 0; i < places.length; i += 6) best = Math.min(best, Math.hypot(...[0, 1, 2].map((k) => Math.max(b.box[0][k] - places[i + k], 0, places[i + k] - b.box[1][k]))));
    return best;
  };

  // Every body, shaped once and thinned for each act it plays in.
  const parts = [];
  for (const a of ACTS) for (const [i, b] of list.entries()) if (b.group === a.group) parts.push({ act: a, body: b, who: i });
  const only = arg("only", "").split(",").filter(Boolean);
  const running = [];
  for (const [i, b] of list.entries()) {
    const mine = parts.filter((p) => p.body === b);
    const cell = b.cell * rough;
    const { box, ...plain } = b;
    const soil = b.masses.filter((m) => m.soil).map((m) => list.find((x) => x.id === m.soil));
    const rock = b.ground ? list.filter((x) => x.masses.some((m) => m.soil === b.id)) : [];
    const key = createHash("sha1").update(field).update(JSON.stringify([plain, [...soil, ...rock].map((s) => ({ ...s, box: 0 })), cell, PIXELS, ACTS.map((a) => [a.from, a.to, a.ease]), 11])).digest("hex").slice(0, 16);
    const stem = `${CACHE}/${b.id}@`;
    const last = () => {
      const all = fs.readdirSync(CACHE).filter((f) => f.startsWith(`${b.id}@`) && f.endsWith(".0"));
      all.sort((x, y) => fs.statSync(`${CACHE}/${y}`).mtimeMs - fs.statSync(`${CACHE}/${x}`).mtimeMs);
      return all[0]?.slice(b.id.length + 1, -2);
    };
    const from = fs.existsSync(`${stem}${key}.0`) ? key : only.length && !only.includes(b.id) ? last() : null;
    if (from) {
      mine.forEach((p, k) => (p.mesh = readMesh(`${stem}${from}.${k}`)));
      continue;
    }
    const grid = [0, 1, 2].map((k) => Math.ceil((box[1][k] - box[0][k]) / cell));
    const t = Date.now();
    const r = await gpu.call("mesh", { body: i, low: box[0], cell, grid, key: b.id });
    if (r.over) say(`  ${b.id}: ${r.over} bricks overflowed`);
    const points = gpu.take(`${b.id}-points`, Float32Array);
    const quads = gpu.take(`${b.id}-quads`, Uint32Array);
    const ms = Date.now() - t;
    // Loose stones are thinned to 1 cm, wherever they end up.
    const acts = mine.map((p) => ({ places: p.act.places, pixels: PIXELS * b.fine * (p.act.ease ?? 1), flat: b.group === "loose" ? 0.012 : 0, aside: b.group === "far" ? 1.7 : 2.8, size: Math.min(900, Math.max(22, away(b, p.act.places) * 0.35)) * Math.sqrt(rough) }));
    running.push(
      crew.do("body", { points, quads, acts, rounds: 3, foot: box[0][1] + cell * 3, small: b.kind >= 2 ? 400 : b.ground ? 200 : 0 }).then((m) => {
        mine.forEach((p, k) => {
          p.mesh = m.meshes[k];
          writeMesh(`${stem}${key}.${k}`, p.mesh);
        });
        say(`${b.id}: ${r.bricks} bricks ${ms} ms, ${(m.before / 1e3).toFixed(0)}k -> ${m.meshes.map((x) => `${(x.I.length / 3e3).toFixed(1)}k`).join(" and ")} triangles`);
      }),
    );
    // Not more waiting than the threads can hold.
    while (running.length > 9) await running.shift();
  }
  await Promise.all(running);

  // One heap of all points; every part keeps where its own begin.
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
  /** Asks the card about some points: four words each (shelter and weather, tone, held up, spare). */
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
  // A sheet of soil over a gap would hang there like cloth: it goes before anyone asks what hides what.
  for (const p of parts.filter((x) => x.body.ground)) {
    const n = p.mesh.P.length / 3;
    const held = await weather(Uint32Array.from({ length: n }, (_, i) => p.v0 + i), true);
    const m = p.mesh.I;
    for (let k = 0; k < m.length; k += 3) if (!held[m[k] * 4 + 2] && !held[m[k + 1] * 4 + 2] && !held[m[k + 2] * 4 + 2]) I[p.i0 + k + 1] = I[p.i0 + k + 2] = I[p.i0 + k];
  }
  // Which triangles ever show, act by act, looking all the way round from every place of it.
  gpu.give("all-pos", P);
  for (const a of ACTS.slice(0, 2)) {
    const cast = parts.filter((p) => p.act === a || p.act.group === "far");
    const idx = new Uint32Array(cast.reduce((s, p) => s + p.mesh.I.length, 0));
    let at = 0;
    for (const p of cast) {
      idx.set(I.subarray(p.i0, p.i0 + p.mesh.I.length), at);
      p.at = at / 3;
      at += p.mesh.I.length;
    }
    gpu.give("all-idx", idx);
    await gpu.call("see", { key: "all", places: along(a.from, a.to, 2), size: 1536 });
    const bits = gpu.take("all-seen", Uint32Array);
    for (const p of cast) for (let t = 0; t < p.mesh.I.length / 3; t++) if ((bits[(p.at + t) >> 5] >>> ((p.at + t) & 31)) & 1) seen[p.i0 / 3 + t] = 1;
  }
  for (const p of parts) if (p.act.group === "loose") seen.fill(1, p.i0 / 3, (p.i0 + p.mesh.I.length) / 3);
  // Take the neighbours along: a pixel can miss a triangle that the next frame shows.
  const mark = new Uint8Array(points);
  for (let ring = 0; ring < 3; ring++) {
    // Far off a pixel holds many triangles, so there three rings go along.
    const from = ring ? parts.find((p) => p.act.group === "far").i0 / 3 : 0;
    for (let t = from; t < seen.length; t++) if (seen[t]) mark[I[t * 3]] = mark[I[t * 3 + 1]] = mark[I[t * 3 + 2]] = 1;
    for (let t = from; t < seen.length; t++) if (I[t * 3] !== I[t * 3 + 1] && (mark[I[t * 3]] || mark[I[t * 3 + 1]] || mark[I[t * 3 + 2]])) seen[t] = 1;
  }
  const kept = (a) => parts.filter((p) => p.act === a).reduce((s, p) => s + seen.subarray(p.i0 / 3, (p.i0 + p.mesh.I.length) / 3).reduce((x, y) => x + y, 0), 0);
  say(`${(seen.length / 1e6).toFixed(2)}M triangles thinned; ${ACTS.map((a) => `${a.name} shows ${(kept(a) / 1e3).toFixed(0)}k`).join(", ")}`);

  // Weather at every point that shows.
  const used = new Uint8Array(points);
  for (let t = 0; t < seen.length; t++) if (seen[t]) used[I[t * 3]] = used[I[t * 3 + 1]] = used[I[t * 3 + 2]] = 1;
  const ask = Uint32Array.from({ length: used.reduce((s, x) => s + x, 0) });
  for (let i = 0, k = 0; i < points; i++) if (used[i]) ask[k++] = i;
  const made = await weather(ask, false);
  ask.forEach((v, i) => {
    for (let k = 0; k < 4; k++) masks[v * 4 + k] = (made[i * 4] >>> (k * 8)) & 255;
    for (let k = 0; k < 4; k++) tint[v * 4 + k] = (made[i * 4 + 1] >>> (k * 8)) & 255;
    soil[v] = materialId(list[who[v]].material);
  });
  say(`${ask.length} points weathered`);

  // Cut into pieces, one mesh each, with their levels of detail.
  const jobs = [];
  for (const p of parts) {
    if (p.act.group === "loose") {
      const n = p.mesh.P.length / 3;
      const of = (a, k) => a.slice(p.v0 * k, (p.v0 + n) * k);
      jobs.push(crew.do("piece", { name: p.body.id, P: p.mesh.P.map((v, i) => v - p.body.origin[i % 3]), I: p.mesh.I, masks: of(masks, 4), tint: of(tint, 4), material: of(soil, 1), step: 1 / 8192, levels: 4 }).then((mesh) => [{ mesh, part: p, shadow: false }]));
      continue;
    }
    const d = away(p.body, p.act.places);
    const step = 2 ** Math.round(Math.log2(Math.min(0.5, Math.max(1 / 128, d * 0.0003))));
    const shows = [];
    const hidden = [];
    for (let k = 0; k < p.mesh.I.length; k += 3) (seen[(p.i0 + k) / 3] ? shows : hidden).push(p.mesh.I[k], p.mesh.I[k + 1], p.mesh.I[k + 2]);
    if (!shows.length) continue;
    const n = p.mesh.P.length / 3;
    const of = (a, k) => a.slice(p.v0 * k, (p.v0 + n) * k);
    jobs.push(
      crew
        .do("pieces", { name: p.body.id, P: p.mesh.P, I: Uint32Array.from(shows), masks: of(masks, 4), tint: of(tint, 4), material: of(soil, 1), step, size: Math.min(1200, Math.max(26, d * 0.45)) * (rough > 1 ? 1.4 : 1), levels: d > 900 ? 2 : 4 })
        .then((meshes) => meshes.map((mesh) => ({ mesh, part: p, shadow: false }))),
    );
    // What nobody sees throws shadows and is never drawn.
    if (hidden.length > 60 && p.act.group === "near" && !p.body.ground)
      jobs.push(crew.do("shade", { name: `${p.body.id}-shade`, P: p.mesh.P, I: Uint32Array.from(hidden), error: 2.4 }).then((mesh) => (mesh ? [{ mesh, part: p, shadow: true }] : [])));
  }
  const pieces = (await Promise.all(jobs)).flat();
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^rock-(first|later|far|loose)\.(spk|meta\.json)$/.test(f)) fs.rmSync(path.join(OUT, f));
  let all = 0;
  const stones = scatter({ list, heap, parts, stage: "public/sect/stage" });
  for (const a of ACTS) {
    const mine = pieces.filter((x) => x.part.act === a);
    const flags = (x) => (a.group === "near" ? INSTANCE.castShadow : 0) | (x.shadow ? INSTANCE.shadowOnly : 0);
    const e = writePack(path.join(OUT, `rock-${a.name}.spk`), mine.map((x) => x.mesh), a.group === "loose" ? stones.map(({ boulder, ...x }) => ({ ...x, mesh: mine.findIndex((m) => m.part.who === boulder), range: [0, onRidgeTower(x.matrix) ? FIRST_UNTIL : 65535] })) : mine.map((x, i) => ({ mesh: i, matrix: IDENTITY, flags: flags(x), range: [a.range[0], Math.min(a.range[1], endOf(x.part.body))] })));
    fs.writeFileSync(path.join(OUT, `rock-${a.name}.meta.json`), JSON.stringify({ range: a.range, first: a.first }));
    const sum = (l) => (l.reduce((s, x) => s + x.mesh.lods[0].tris, 0) / 1e3).toFixed(0);
    all += e.bytes;
    say(`rock-${a.name}: ${mine.length} pieces, ${sum(mine)}k triangles at full detail (${sum(mine.filter((x) => x.shadow))}k only for shadows), ${(e.counts.tris / 1e3).toFixed(0)}k with all levels, ${(e.bytes / 1e6).toFixed(2)} MB${a.group === "loose" ? `, set down ${stones.length} times` : ""}`);
    const share = new Map();
    for (const x of mine) share.set(x.part.body.id, (share.get(x.part.body.id) ?? 0) + x.mesh.lods[0].tris);
    say("  ", [...share].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, v]) => `${k} ${(v / 1e3).toFixed(0)}k`).join(", "));
  }
  say(`${(all / 1e6).toFixed(2)} MB in all`);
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
