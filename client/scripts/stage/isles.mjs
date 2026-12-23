// The floating islands. Makes their bodies, plants and builds on them and writes public/sect/stage/isle-*.spk, as the
// table in src/stage/scene/isles.ts says.
//
//   node scripts/stage/isles.mjs --from out/plants [--only isle-dawn,...] [--bodies]
//
//   out/plants   the nursery's sheets (scripts/stage/plants/grow.mjs)
//   --only       only these packs
//   --bodies     only the bodies, side by side in the open air, for judging their shapes (isle-dawn.spk, not to keep)
import "./box.mjs";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { deserialize, serialize } from "node:v8";
import { gzipSync } from "node:zlib";
import { ISLES } from "../../src/stage/scene/isles.ts";
import { moverId } from "../../src/stage/scene/movers.ts";
import { INSTANCE, placement, writePack } from "./pack-lib.mjs";
import { BODIES, specOf } from "./isles/bodies.mjs";
import { stone } from "./isles/stone.mjs";

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
const OUT = "public/sect/stage";
const CACHE = "node_modules/.isles";
/** Unpacked lists all lie in one buffer; the packer wants each in its own. */
const apart = (x) => (ArrayBuffer.isView(x) ? x.slice() : Array.isArray(x) ? x.map(apart) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, apart(v)])) : x);
/** A body takes ten seconds, so it is kept on the machine that made it until something about it changes. */
const kept = new Map();
function body(name, error = BODIES[name].error) {
  const id = `${name}-${Math.round(error * 100)}`;
  if (kept.has(id)) return kept.get(id);
  const how = ["body.c", "stone.mjs"].map((f) => fs.readFileSync(`scripts/stage/isles/${f}`));
  const key = createHash("sha1").update(specOf(BODIES[name])).update(how[0]).update(how[1]).digest("hex").slice(0, 12);
  const file = `${CACHE}/${id}-${key}.bin`;
  let b;
  if (fs.existsSync(file)) b = apart(deserialize(fs.readFileSync(file)));
  else {
    b = stone(name, { error });
    fs.mkdirSync(CACHE, { recursive: true });
    for (const f of fs.readdirSync(CACHE)) if (f.startsWith(`${id}-`)) fs.rmSync(`${CACHE}/${f}`);
    fs.writeFileSync(file, serialize(b));
  }
  kept.set(id, b);
  return b;
}
const squeeze = (file) => {
  fs.writeFileSync(file, gzipSync(fs.readFileSync(file), { level: 9 }));
  return (fs.statSync(file).size / 1e6).toFixed(2);
};

if (process.argv.includes("--bodies")) {
  const all = Object.keys(BODIES).map((n) => body(n).mesh);
  const file = path.join(OUT, "isle-dawn.spk");
  const e = writePack(file, all, all.map((_, i) => ({ mesh: i, matrix: placement([-1000 - i * 400, 400, -300], 0, 1), flags: INSTANCE.castShadow })));
  console.log(squeeze(file), "MB", JSON.stringify(e.counts));
  process.exit(0);
}

const { HOUSES } = await import("./isles/houses.mjs");
const { IsleBed, plant, stand } = await import("./isles/garden.mjs");
const { chain, chance } = await import("./plants/lib.mjs");

const camera = JSON.parse(fs.readFileSync(path.join(OUT, "camera.json"), "utf8")).frames;
const looks = camera.map(({ p, q: [x, y, z, w] }) => ({ p, d: [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))] }));
/** How near the flight comes to a place in these frames, where it can be in the picture. */
function near(at, from, to, r = 0) {
  let best = 1e9;
  for (let f = Math.max(1, from); f <= Math.min(looks.length, to); f += 2) {
    const { p, d } = looks[f - 1];
    const v = at.map((c, k) => c - p[k]);
    const far = Math.hypot(...v);
    if ((v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / (far || 1) + r / Math.max(far, r || 1) > 0.72) best = Math.min(best, far - r);
  }
  return best;
}
/** How wide a body is, metres to each side. */
const WIDE = Object.fromEntries(Object.entries(BODIES).map(([n, b]) => [n, Math.max(...b.lumps.filter((l) => l.soil || l.hangs).map((l) => Math.hypot(l.x, l.z) + Math.hypot(l.ex, l.ez) * 0.7 + l.r))]));
const houses = new Map();
const house = (id) => houses.get(id) ?? houses.set(id, HOUSES[id]()).get(id);

const only = arg("only", "").split(",").filter(Boolean);
for (const pack of new Set(ISLES.map((i) => i.pack))) {
  if (only.length && !only.includes(pack)) continue;
  const bed = new IsleBed();
  const mine = ISLES.filter((i) => i.pack === pack);
  // A body is worked out as finely as the nearest place it is seen from in this pack can tell: about three
  // pixels of the largest screen.
  const fine = (name) => {
    const least = Math.min(...mine.filter((i) => i.body === name).map((i) => ((i.judged ?? near(i.at, ...i.frames, WIDE[name] * i.size)) * 0.001) / i.size));
    return Math.min(2.4, Math.max(0.85, least / BODIES[name].error)) * BODIES[name].error;
  };
  for (const isle of mine) {
    const b = body(isle.body, fine(isle.body));
    const wide = (Math.max(b.mesh.bounds.hi[0] - b.mesh.bounds.lo[0], b.mesh.bounds.hi[2] - b.mesh.bounds.lo[2]) / 2) * isle.size;
    const away = near(isle.at, ...isle.frames, wide);
    bed.with = { range: isle.frames, mover: isle.mover ? moverId(isle.mover) : undefined, shade: isle.shade, tint: isle.tint };
    const m = stand(isle);
    bed.put(b.mesh, m, {});
    const levels = BODIES[isle.body].seats ?? [];
    const seats = [];
    for (const [id, x, z, turn, size = 1] of isle.built ?? []) {
      const seat = levels.reduce((a, s) => (Math.hypot(s.at[0] - x, s.at[1] - z) < Math.hypot(a.at[0] - x, a.at[1] - z) ? s : a));
      const own = placement([x, seat.y, z], (turn * Math.PI) / 180, size / isle.size);
      bed.put(house(id), chain(m, own), {});
      seats.push([x, z, { pagoda: 6, hall: 14, house: 8, pavilion: 3.6 }[id] * (size / isle.size)]);
    }
    const grown = plant(bed, isle, b.top, away, seats);
    // What has broken off hovers close under the rim, all of it where it broke off.
    const rng = chance(isle.at[0] * 7 + isle.at[2]);
    const [hx, hz] = [0, 2].map((k) => (b.mesh.bounds.hi[k] - b.mesh.bounds.lo[k]) / 2);
    const [mx, mz] = [0, 2].map((k) => (b.mesh.bounds.hi[k] + b.mesh.bounds.lo[k]) / 2);
    const side = rng.range(0, 6.28);
    for (let i = 0; i < (isle.stones ?? 0); i++) {
      const a = side + (i % 3 === 2 ? 2.6 : 0) + rng.range(-0.45, 0.45);
      const r = rng.range(0.66, 0.84);
      const s = rng.range(0.6, 1.3) * Math.max(0.8, isle.size) * (i % 3 ? 0.7 : 1.4);
      const y = b.mesh.bounds.lo[1] * rng.range(0.2, 0.42);
      const tip = rng.range(-0.5, 0.5);
      const spin = placement([mx + Math.cos(a) * r * hx, y, mz + Math.sin(a) * r * hz], rng.range(0, 6.28), s / isle.size);
      bed.put(body(i % 2 ? "slab" : "chip").mesh, chain(chain(m, spin), [Math.cos(tip), -Math.sin(tip), 0, 0, Math.sin(tip), Math.cos(tip), 0, 0, 0, 0, 1, 0]), {});
    }
    console.log(`${pack} ${isle.name}: ${isle.body} ${(wide * 2).toFixed(0)} m wide, ${away.toFixed(0)} m away, ${JSON.stringify(grown)}`);
  }
  // The nursery reckons with a narrower lens than the flight has.
  bed.trim((p, from, to) => near(p, from, to) * 1.6);
  const file = path.join(OUT, `${pack}.spk`);
  const e = bed.write(file);
  const spans = ISLES.filter((i) => i.pack === pack).map((i) => i.frames);
  const last = Math.max(...spans.map((s) => s[1]));
  // Sidecar for the scene's index: the frames any of them can be seen from.
  fs.writeFileSync(path.join(OUT, `${pack}.meta.json`), JSON.stringify({ range: [Math.min(...spans.map((s) => s[0])), last >= 1729 ? 65535 : last] }));
  const by = bed.meshes.map((x) => [x.name, x.counts.vertices]).sort((a, c) => c[1] - a[1]).slice(0, 12);
  console.log(`${pack}: ${(e.bytes / 1e6).toFixed(2)} MB, ${JSON.stringify(e.counts)}; most in ${by.map((x) => x.join(" ")).join(", ")}`);
}
