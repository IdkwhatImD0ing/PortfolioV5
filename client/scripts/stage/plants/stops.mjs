// Sets the plants of the nine later stops and of all rock between them out, one pack for each: plants-forge ...
// plants-summit, and plants-range for the ridges and peaks between.
//
//   node scripts/stage/plants/grow.mjs --stop steles        one pack, or several: --stop forge,range
//
// Three hands work here. The first clothes the rock: small trees packed on heads and ledges, creepers and scrub down
// the joints, clean faces left alone. The second takes the level ground: grass, clumps, reeds, and growth along every
// line where stone meets soil. The third sets by name what a stop is remembered for (HEROES below).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { LaterBed } from "./beds.mjs";
import { eachTriangle, Ground, landHeight } from "./ground.mjs";
import { readPack } from "../pack-lib.mjs";
import { CHERRIES, cherry } from "./blossom.mjs";
import { add, apply, chance, clamp, cross, dot, len, matrix, mix, mul, noise, ramp, square, sub, unit } from "./lib.mjs";
import { along } from "./pine.mjs";

const OUT = "public/sect/stage";
const UP = [0, 1, 0];
const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const camera = JSON.parse(fs.readFileSync(`${OUT}/camera.json`, "utf8")).frames;
/** Metres round the flight that stay empty. */
const CLEAR = 6;
const PAVED = /paving|step|carved|ashlar|marble/;
const FLAT = { flags: 0 };
/**
 * Metres as near as which a bush is a bush, and beyond them a small round tree. The crags round the mission hall lie under the
 * flight, which looks down on them against white cloud: there one sees the stalk of every such tree.
 */
const leafy = (id) => (id === "mission" ? 110 : 52);
/** What lies on the ground and is seen from above or not at all. */
const LOWLY = /moss|litter|joint|petals|weeds|rim-/;
const { MATERIALS } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
const WAY = new Set(MATERIALS.flatMap((m, i) => (/^(paving|step|carved|ashlar|marble|timber_dark|bamboo)$/.test(m.name) ? [i] : [])));

// ---- the flight
const look = ({ q: [x, y, z, w] }) => [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))];
const eyes = [];
for (let f = 206; f <= 1729; f += 5) eyes.push({ f, p: camera[f - 1].p, d: look(camera[f - 1]), cap: L.seaCap(f) });
const path3 = Float64Array.from(camera.slice(200, 1729).flatMap((c) => c.p));
/** How near the flight comes. */
function gapOf([x, y, z]) {
  let best = 1e18;
  for (let i = 0; i < path3.length; i += 3) {
    const [a, b, c] = [path3[i] - x, path3[i + 1] - y, path3[i + 2] - z];
    const q = a * a + b * b + c * c;
    if (q < best) best = q;
  }
  return Math.sqrt(best);
}
/** The same for the frames from a to b only. */
function nearest([x, y, z], a, b) {
  let best = 1e9;
  for (const { f, p } of eyes) if (f >= a - 5 && f <= b + 5) best = Math.min(best, Math.hypot(p[0] - x, p[1] - y, p[2] - z));
  return best;
}
/** In how many sampled frames p stands in the picture and over the cloud, from how near, and how it is lit then. */
function views(p, from = 0, r = 2) {
  let n = 0;
  let near = 1e9;
  const sea = L.seaTop(p[0], p[2]);
  for (const e of eyes) {
    if (e.f < from) continue;
    const [a, b, c] = [p[0] - e.p[0], p[1] - e.p[1], p[2] - e.p[2]];
    const l = Math.sqrt(a * a + b * b + c * c);
    if (a * e.d[0] + b * e.d[1] + c * e.d[2] < l * Math.cos(Math.min(1.5, 0.64 + r / l))) continue;
    if (p[1] < Math.min(sea, e.cap) - 5) continue;
    n++;
    if (l < near) near = l;
  }
  return { n, near };
}
/**
 * The same, asked of the land between as well: from which frames the flight has p in sight (or would have, with the head
 * turned), and how near it is then. A placing is only there for those: the card can hold 131,000 of them in one picture,
 * and from frame 440 one looks over half the sect. tall: how far over p its top stands. Within `always` metres it counts
 * as in sight wherever one looks.
 */
let land;
function sight(p, from = 0, tall = 1.5, always = 0) {
  land ??= landHeight(OUT);
  let near = 1e9;
  const seen = [];
  const sea = L.seaTop(p[0], p[2]);
  for (let k = 0; k < eyes.length; k += 2) {
    const e = eyes[k];
    if (e.f < from) continue;
    const [a, b, c] = [p[0] - e.p[0], p[1] + tall - e.p[1], p[2] - e.p[2]];
    const l = Math.sqrt(a * a + b * b + c * c);
    if (l < always) {
      seen.push([e.f, l]);
      continue;
    }
    const ahead = (a * e.d[0] + b * e.d[1] + c * e.d[2]) / l;
    if (l > 60 && ahead < 0.42) continue;
    if (p[1] + tall < Math.min(sea, e.cap) - 3.5) continue;
    const flat = Math.hypot(a, c);
    let open = true;
    for (let t = 9; t < flat - 7; t += 5) {
      const u = t / flat;
      if (land(e.p[0] + a * u, e.p[2] + c * u) > e.p[1] + b * u + 2.5) {
        open = false;
        break;
      }
    }
    if (!open) continue;
    seen.push([e.f, l]);
    if (ahead > 0.8 && l < near) near = l;
  }
  return { near, seen, range: span(seen, 1e9, dice(p)) ?? [1, 0], n: seen.length ? 1 : 0 };
}
/** A number from 0 to 1 that belongs to the place, so that asking for it leaves everything else where it stands. */
const dice = ([x, y, z]) => {
  const v = Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/**
 * The frames a placing is there, out of sight()'s list: from where it is first in sight and within `reach` metres to
 * where it last is, and a little more on both sides, for each a different little, so that no two things of a slope begin
 * in the same picture. Where it only comes too near (not into sight), the frame is the exact one.
 */
function span(seen, reach, roll) {
  const a = seen.findIndex(([, d]) => d < reach);
  if (a < 0) return undefined;
  let b = seen.length - 1;
  while (seen[b][1] >= reach) b--;
  const crossing = ([f0, d0], [f1, d1]) => Math.round(f0 + ((f1 - f0) * (d0 - reach)) / (d0 - d1));
  const grown = a > 0 && seen[a][0] - seen[a - 1][0] < 11;
  const shrunk = b < seen.length - 1 && seen[b + 1][0] - seen[b][0] < 11;
  const first = grown ? crossing(seen[a - 1], seen[a]) : seen[a][0] - 12 - Math.floor(roll * 17);
  const last = shrunk ? crossing(seen[b + 1], seen[b]) : seen[b][0] + 12 + Math.floor(roll * 17);
  return [Math.max(0, first), last > 1690 ? 65535 : last];
}
/**
 * How far away something this wide begins, metres: where it is four to seven pixels wide on a screen of 900 rows, each
 * at its own. So a bare ledge turns green tuft by tuft while it is still far.
 */
const reachOf = (wide, roll, flat = false) => clamp((wide * 1427) / ((flat ? 6 : 3.6) + 3.4 * ((roll * 7.13) % 1)), 60, 480);
/** Does the cloud hide the rock a tree stands on, so that its crown would swim alone in it? */
const drowned = (p) => p[1] < L.seaTop(p[0], p[2]) + 7 || (p[2] < -672 && p[2] > -720 && p[0] > -190 && p[0] < -90 && p[1] < 156);
/** Is there rock behind a curtain this wide, or would its ends hang in the air? */
function backed(p, n, half) {
  land ??= landHeight(OUT);
  const l = Math.hypot(n[0], n[2]) || 1;
  const [a, b] = [n[0] / l, n[2] / l];
  return [-half, half].every((s) => land(p[0] - b * s - a * 1.6, p[2] + a * s - b * 1.6) > p[1] - 0.6);
}
/** The frames a tree at one of the marked places is there: while its rock is, and while it is in sight. */
function whileSeen(r, from) {
  const v = sight(r.p, Math.max(from, r.first), 5);
  return v.n ? [Math.max(v.range[0], r.first), Math.min(v.range[1], r.last)] : [r.first, r.last];
}
/** The frames the flight is within 270 m of p, to the frame: each tree changes hands in its own picture. */
function nearTo(p) {
  let a = 0;
  let b = 0;
  for (let i = 205; i < 1729; i++) if (Math.hypot(camera[i].p[0] - p[0], camera[i].p[1] - p[1], camera[i].p[2] - p[2]) < 270) {
    a ||= i + 1;
    b = i + 1;
  }
  return a ? [a, b > 1690 ? 65535 : b] : [1, 0];
}
/** Every way in the sect: laid stone and planks one walks on, by the metre. x,z -> heights. */
let trodden;
function ways() {
  if (trodden) return trodden;
  trodden = new Map();
  eachTriangle(OUT, /^(?!rock|plants|water)/, [-600, 0, -1700, 600, 420, -240], (ax, ay, az, bx, by, bz, cx, cy, cz, m) => {
    if (!WAY.has(m)) return;
    const n = cross([bx - ax, by - ay, bz - az], [cx - ax, cy - ay, cz - az]);
    if (n[1] < 0.8 * len(n) || len(n) < 0.02) return;
    const k = `${Math.floor((ax + bx + cx) / 3)},${Math.floor((az + bz + cz) / 3)}`;
    const y = (ay + by + cy) / 3;
    const l = trodden.get(k);
    if (!l) trodden.set(k, [y]);
    else if (l.every((v) => Math.abs(v - y) > 0.8)) l.push(y);
  });
  return trodden;
}
/** Would something this wide and this tall with its foot at p stand on a way, hang over it or hide it? */
function blocks([x, y, z], wide, tall) {
  const w = ways();
  const r = Math.ceil(wide);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    if (Math.hypot(i, j) > wide) continue;
    for (const h of w.get(`${Math.floor(x + i)},${Math.floor(z + j)}`) ?? []) if (y + tall > h - 0.4 && y < h + 3) return true;
  }
  return false;
}
/**
 * The places the rock builder has marked, those that still have rock under them. (Some lie on a crest that only throws a
 * shadow, or on rock that has been moved since.)
 */
function rootsOf(id, rng, names) {
  const list = JSON.parse(fs.readFileSync(`${OUT}/roots.json`, "utf8")).filter((r) => (r[8] ?? "first") === id && r[6] !== "ground").map(([x, y, z, nx, ny, nz, kind, size]) => ({ p: [x, y, z], n: [nx, ny, nz], kind, size, r: rng(), held: false }));
  holds(list, names);
  return list.filter((r) => r.held);
}
/** How far p lies from the triangle a, b, c. */
function offTriangle(p, a, b, c) {
  const n = unit(cross(sub(b, a), sub(c, a)));
  const inside = [[a, b], [b, c], [c, a]].every(([u, v]) => dot(cross(sub(v, u), sub(p, u)), n) >= 0);
  if (inside) return Math.abs(dot(sub(p, a), n));
  return Math.min(...[[a, b], [b, c], [c, a]].map(([u, v]) => {
    const d = sub(v, u);
    const t = clamp(dot(sub(p, u), d) / (dot(d, d) || 1));
    return len(sub(p, add(u, d, t)));
  }));
}
/** Marks everything in the list that has rock within `slack` metres of its foot (held), and from which frame to which it has. */
export function holds(list, names, since = 0, slack = 0.48) {
  const cells = new Map();
  for (const r of list) {
    const k = `${Math.floor(r.p[0] / 3)},${Math.floor(r.p[2] / 3)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(r);
  }
  const at = (a, b, c) => Math.min(a, b, c) - slack;
  const to = (a, b, c) => Math.max(a, b, c) + slack;
  eachTriangle(OUT, names, [-2000, -100, -2700, 2000, 600, 400], (ax, ay, az, bx, by, bz, cx, cy, cz, m, open, first, last) => {
    if (last < since || (since && first > since)) return;
    const [x0, x1, y0, y1, z0, z1] = [at(ax, bx, cx), to(ax, bx, cx), at(ay, by, cy), to(ay, by, cy), at(az, bz, cz), to(az, bz, cz)];
    for (let i = Math.floor(x0 / 3); i <= Math.floor(x1 / 3); i++) for (let j = Math.floor(z0 / 3); j <= Math.floor(z1 / 3); j++) for (const r of cells.get(`${i},${j}`) ?? []) {
      if (r.held && r.first <= first && r.last >= last) continue;
      const [x, y, z] = r.p;
      if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) continue;
      if (offTriangle(r.p, [ax, ay, az], [bx, by, bz], [cx, cy, cz]) < slack) {
        r.first = r.held ? Math.min(r.first, first) : first;
        r.last = r.held ? Math.max(r.last, last) : last;
        r.held = true;
      }
    }
  });
}
/** The sun at a frame, as a direction. */
function sunAt(f) {
  const K = L.SUN_KEYS;
  const k = clamp(K.findIndex((s) => s[0] >= f), 1, K.length - 1);
  const t = clamp((f - K[k - 1][0]) / (K[k][0] - K[k - 1][0]));
  const [turn, high] = [1, 2].map((i) => (mix(K[k - 1][i], K[k][i], t) * Math.PI) / 180);
  return [Math.sin(turn) * Math.cos(high), Math.sin(high), -Math.cos(turn) * Math.cos(high)];
}

/** Looks no crown may cross: from the hold of a stop to the middle of everything one can click there. */
const HOLDS = { forge: [352], arena: [516], mission: [600, 619], library: [772], steles: [964, 974, 984], scroll: [1083, 1091, 1103], formation: [1208], abode: [1335, 1360, 1380, 1400, 1420], summit: [1540, 1560, 1600, 1639, 1647] };
const spots = [...JSON.parse(fs.readFileSync(`${OUT}/meta.json`, "utf8")).hotspots, { id: "condor", center: [-5.5, 330.3, -1455.4], size: [6, 4, 6] }];
const LOOKS = [];
for (const s of L.STOPS)
  for (const h of spots) {
    if (Math.hypot(h.center[0] - s.at[0], h.center[2] - s.at[2]) > 75 || Math.abs(h.center[1] - s.at[1]) > 60) continue;
    const tall = h.size[1] > 6 ? [-0.36, 0, 0.36] : [0];
    for (const f of HOLDS[s.id]) for (const t of tall) LOOKS.push({ a: camera[f - 1].p, b: add(h.center, UP, t * h.size[1]), r: Math.min(3.5, Math.max(...h.size) * 0.3), id: h.id });
  }
// The ring of characters in the scroll's paving, and the light under the scroll: nothing stands before them on the way in.
{
  const s = L.STOPS.find((q) => q.id === "scroll");
  for (const f of [1050, 1065, 1075, 1085, 1091, 1103]) for (const [x, y, z] of [[0, 0, 0.2], [-8, 0, 0.2], [8, 0, 0.2], [0, -7, 0.2], [0, 7, 0.2], [0, 0, 4], [-9, 2, 3], [9, 2, 3]]) LOOKS.push({ a: camera[f - 1].p, b: L.stopPoint(s, x, y, z), r: 3.2, id: "the scroll's ring" });
}
// The formation's floor, from its hold: no crown on the near crags stands before the rings.
{
  const s = L.STOPS.find((q) => q.id === "formation");
  for (let k = 0; k < 20; k++) for (const r of [30, 46]) LOOKS.push({ a: camera[1207].p, b: L.stopPoint(s, Math.cos(k * 0.31416) * r, Math.sin(k * 0.31416) * r, 0.3), r: 2.5, id: "the formation's floor" });
}
// The letters of the twenty steles, from their hold.
{
  const pack = readPack(`${OUT}/steles-stones.spk`);
  const W = pack.words("instances");
  const F = new Float32Array(W.buffer, W.byteOffset, W.length);
  for (let i = 0; i < W.length; i += 20) if (/slab/.test(pack.head.meshes[W[i + 12]].name)) for (const y of [1.6, 3.6]) LOOKS.push({ a: camera[973].p, b: [F[i + 3], F[i + 7] + y, F[i + 11]], r: 0.9, id: "a stele" });
}
// The seven drums in the mission hall's paving.
for (const f of [600, 610, 619]) for (const [x, z] of [[-133.8, -584.8], [-133.5, -587.5], [-128.2, -587.8], [-125.6, -592], [-121.1, -595.9], [-116.6, -598], [-111.5, -599.9]]) LOOKS.push({ a: camera[f - 1].p, b: [x, 140.6, z], r: 1.4, id: "a drum" });
const crosses = (p, r) =>
  LOOKS.find(({ a, b, r: w }) => {
    const d = sub(b, a);
    const t = clamp(dot(sub(p, a), d) / dot(d, d), 0, 0.97);
    const c = add(a, d, t);
    return len(sub(p, c)) < r + w * t;
  });

// ---- how things stand
/** Sixteen ways to turn and sizes in steps are enough for what stands far off, and pack to half as much. */
const turned = ([x, z]) => {
  const a = (Math.round((Math.atan2(z, x) / 6.28318) * 16) / 16) * 6.28318;
  return [Math.cos(a), Math.sin(a)];
};
const sized = (s) => Math.round(s * 32) / 32;
const toned = (t) => t.map((v) => Math.round(v * 8) / 8);
const facing = (p, [dx, dz], s) => {
  const l = Math.hypot(dx, dz) || 1;
  const x = [dx / l, 0, dz / l];
  return matrix(x, UP, cross(x, UP), s, p);
};
const lying = (p, n, a, s) => {
  const y = unit(n);
  const [x0] = square(y, [Math.cos(a), 0, Math.sin(a)]);
  return matrix(x0, y, cross(x0, y), s, p);
};
/** On a wall that faces n: x along it, z away from it, leaning with it. */
const against = (p, n, s, lean = 0) => {
  const z = unit([n[0], n[1] * lean, n[2]]);
  const x = unit(cross(UP, z));
  return matrix(x, cross(z, x), z, s, p);
};
const patch = (x, z, size, seed = 0) => noise(x / size + seed, 3.7 + seed, z / size) * 0.7 + noise((x / size) * 2.7, seed, (z / size) * 2.7) * 0.3;

/** How a stop's growth is toned, and how much of it there is. */
const MOOD = {
  forge: { tint: [0.84, 0.8, 0.74], trees: 0.55, scrub: 0.45, snags: 0.4, dry: 0.85, vines: 0.2, lawn: 0.35 },
  arena: { tint: [1.1, 1.02, 0.92], trees: 1, scrub: 0.8, snags: 0.12, dry: 0.7, vines: 0.4, lawn: 0.9 },
  mission: { tint: [1.14, 1.05, 0.94], trees: 1.1, scrub: 1, snags: 0.03, dry: 0.3, vines: 0.8, lawn: 1 },
  library: { tint: [1.14, 1.06, 0.95], trees: 1, scrub: 1, snags: 0.02, dry: 0.2, vines: 0.8, lawn: 1.15 },
  steles: { tint: [1.08, 1.06, 0.95], trees: 1.1, scrub: 1, snags: 0.05, dry: 0.4, vines: 0.8, lawn: 1 },
  scroll: { tint: [1.22, 1.2, 1.04], trees: 1.1, scrub: 1, snags: 0.04, dry: 0.3, vines: 0.9, lawn: 1.05 },
  formation: { tint: [1.24, 1.2, 1.0], trees: 1.35, scrub: 1.3, snags: 0.05, dry: 0.3, vines: 1, lawn: 1 },
  abode: { tint: [1.25, 1.3, 1.2], trees: 1, scrub: 1.1, snags: 0.02, dry: 0.1, vines: 1.3, lawn: 1 },
  summit: { tint: [1.2, 1.22, 1.2], trees: 0.9, scrub: 0.8, snags: 0.12, dry: 0.6, vines: 0.4, lawn: 0.7 },
  range: { tint: [1.1, 1.1, 0.97], trees: 0.8, scrub: 0.78, snags: 0.04, dry: 0.4, vines: 0.8, lawn: 0 },
};

export function growStop(id, say) {
  const rng = chance(7000 + id.length * 131 + id.charCodeAt(0) * 7 + id.charCodeAt(1));
  const stop = L.STOPS.find((s) => s.id === id);
  const from = L.SHOWS_FROM[id] ?? 206;
  const mood = MOOD[id];
  const bed = new LaterBed(/forge|abode|summit/.test(id));
  const taken = [];
  const free = (p, r) => taken.every((t) => Math.hypot(t[0] - p[0], t[2] - p[2]) > (t[3] + r) * 0.72 || Math.abs(t[1] - p[1]) > 7);
  const claim = (p, r) => taken.push([...p, r]);
  const tone = (s = 0.14, k = 1) => {
    const l = rng.range(1 - s, 1 + s) * k;
    const w = rng.bell(0.06);
    return [l * (1 + w) * mood.tint[0], l * mood.tint[1], l * (1 - w) * mood.tint[2]];
  };
  /** Ivy on sunlit stone looks chalky unless it is darker and warmer than its picture. */
  const ivy = () => {
    const [r, g, b] = tone(0.2, 1);
    return [r * 0.80, g * 0.77, b * 0.56];
  };
  const straw = () => mul([1.6, 1.36, 0.92], rng.range(0.85, 1.05));
  const plan = stop && ((x, y, z = 0) => L.stopPoint(stop, x, y, z));
  /** A direction of the stop's own plan in the world, as x and z. */
  const way = stop && ((x, y) => {
    const [a, b] = [plan(0, 0), plan(x, y)];
    return [b[0] - a[0], b[2] - a[2]];
  });
  /**
   * The frames for something small of this kind and size at p, or undefined when it never gets near enough to be told.
   * What grows in the same six metres is asked for once.
   */
  const cells = new Map();
  const wake = (name, p, s, v) => {
    if (!v) {
      const k = p.map((c, i) => Math.floor(c / (i === 1 ? 3 : 6))).join();
      if (!cells.has(k)) cells.set(k, sight(p, from, 1.5, 150));
      v = cells.get(k);
    }
    const roll = dice(p);
    return span(v.seen, reachOf(2 * bed.radius(name) * s, roll, LOWLY.test(name)), roll);
  };
  const names = stop ? new RegExp(`^rock-${id}\\.`) : /^rock-range(-back)?\./;
  const ctx = { id, stop, names, bed, rng, say, tone, ivy, straw, plan, way, wake, free, claim, mood, from };

  let ground;
  if (stop) {
    const [x, y, z] = stop.at;
    const R = stop.radius + 14;
    ground = new Ground(OUT, [x - R, y - 5, z - R, x + R, y + 4.2, z + R], 0.2, new RegExp(`^(${id}-|rock-${id})`));
    ctx.ground = ground;
    say("ground read");
    HEROES[id]?.(ctx);
    say("heroes set", JSON.stringify(bed.counts));
  }
  rocks(ctx, names);
  say("rock clothed");
  if (stop) {
    floors(ctx);
    say("ground grown over");
    AFTER[id]?.(ctx);
  }
  bed.trim(nearest);
  const e = bed.write(`${OUT}/plants-${id}.spk`);
  fs.writeFileSync(`${OUT}/plants-${id}.meta.json`, `${JSON.stringify({ first: false })}\n`);
  if (process.argv.includes("--weigh")) say(bed.meshes.map((m, i) => [m.counts.vertices, m.name, m.lods.map((l) => l.tris).join("/"), bed.instances.filter((q) => q.mesh === i).length]).sort((x, y) => y[0] - x[0]).map((x) => x.join(" ")).join(", "));
  const verts = bed.meshes.reduce((s, m) => s + m.counts.vertices, 0);
  say(`plants-${id}: ${(e.bytes / 1e6).toFixed(2)} MB, ${bed.instances.length} placed, ${bed.meshes.length} meshes, ${(verts / 1e3).toFixed(0)}k vertices ${JSON.stringify(bed.counts)}`);
}

// ---------------------------------------------------------------------------------------------------- the rock
/** Where nothing may grow although it is rock: letters, the moon gate's mouth, falling water. */
function barred(id, [x, y, z]) {
  if (id !== "abode") return false;
  if (Math.hypot(x - L.FALL.lip[0], z - L.FALL.lip[2]) < 6.5) return true;
  if (Math.hypot(x - 178.8, z + 1369.2) < 4.6 && Math.abs(y - 279.8) < 11.5) return true;
  return Math.hypot(x - 197.2, z + 1361.8) < 5.4 && y < 266 && y > 248;
}

function rocks(ctx, names) {
  const { id, stop, bed, rng, tone, ivy, straw, free, claim, mood, from, ground } = ctx;
  // Every kind costs its shape once in each pack, so each stop has only one of three; the ridges between have them all.
  const PEAKS = ["peak-b", "peak-e", "peak-d", "peak-h", "peak-g", ...(stop ? [["peak-a", "peak-c", "peak-f"][L.STOPS.indexOf(stop) % 3]] : ["peak-a", "peak-c", "peak-f"])];
  // Trees that stand near enough to have boughs of their own: out of the places the rock builder has marked.
  const own = (ctx.roots ??= rootsOf(id, rng, names));
  own.sort((a, b) => b.size * (0.5 + b.r) - a.size * (0.5 + a.r));
  const cliffs = id === "forge" ? ["cliff-c", "cliff-f", "snag-b"] : id === "summit" ? ["cliff-a", "cliff-c", "cliff-f"] : ["cliff-a", "cliff-c", "cliff-f", "cliff-f", "cliff-g"];
  const mids = id === "forge" ? ["mid-d", "snag-a", "mid-g"] : id === "arena" ? ["mid-c", "mid-f", "mid-g"] : id === "abode" || id === "summit" ? ["mid-c", "mid-h", "mid-g"] : ["mid-f", "mid-h", "mid-g"];
  const near = [];

  for (const r of own) {
    const v = views(r.p, from, 5);
    if (v.n < 2 || v.near > (stop ? 74 : 88) || barred(id, r.p) || drowned(r.p)) continue;
    const [x, y, z] = r.p;
    // Rock that carries a building's floor belongs to the ground, not to the cliff.
    if (stop && Math.hypot(x - stop.at[0], z - stop.at[2]) < stop.radius * 0.8 && Math.abs(y - stop.at[1]) < 1.6) continue;
    const group = patch(x + y * 0.4, z - y * 0.3, 24, 1) + 0.1 * ramp(1, 5, r.size);
    const flat = ramp(0.35, 0.75, r.n[1]);
    const want = (r.kind === "crack" ? 0.16 : 0.12 + 0.42 * flat) * mood.trees + group * 0.9;
    if (r.r > want) continue;
    const big = r.size > 2.4 && flat > 0.4 && v.near > 24;
    const s = (big ? rng.range(0.7, 1.15) : rng.range(0.85, 1.7)) * mix(1, 0.72, ramp(40, 88, v.near)) * (rng() < 0.12 ? 1.25 : 1);
    const reach = (big ? 3 : 1.9) * s;
    const head = add(r.p, UP, (big ? 6 : 2.4) * s);
    if (!free(r.p, reach) || gapOf(add(r.p, UP, (big ? 4 : 1.4) * s)) < CLEAR + reach || gapOf(head) < CLEAR + reach * 0.8 || blocks(r.p, reach + 1.4, (big ? 6.5 : 2.6) * s) || crosses(add(r.p, UP, (big ? 4.2 : 1.6) * s), reach)) continue;
    const name = rng() < mood.snags && (big || r.kind !== "crack") ? (big ? "snag-a" : "snag-b") : rng.pick(big ? mids : cliffs);
    bed.tree(name, facing(add(r.p, UP, -0.14), [r.n[0] + rng.bell(0.25), r.n[2] + rng.bell(0.25)], s), { tint: mul(tone(), 1.12), phase: x, range: whileSeen(r, from), whole: nearTo(r.p), coarse: v.near > 34 });
    claim(r.p, reach);
    near.push(r.p);
    bed.note(big ? "ledge pine" : "cliff pine");
  }

  const box = stop ? [stop.at[0] - 130, stop.sea - 60, stop.at[2] - 130, stop.at[0] + 130, 420, stop.at[2] + 130] : [-1500, 10, -2600, 1500, 460, 200];
  // The backs of the first stretch's mountains carry its trees already where that stretch could see them.
  const old = new Set();
  if (!stop) {
    const w = readPack(`${OUT}/plants-all.spk`).words("instances");
    const F = new Float32Array(w.buffer);
    for (let i = 0; i < w.length; i += 20) if (w[i + 15] >>> 16 > 300) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) old.add(`${Math.floor(F[i + 3] / 5 + a * 0.5)},${Math.floor(F[i + 11] / 5 + b * 0.5)},${Math.round(F[i + 7] / 12)}`);
  }
  const most = 0.62;
  const per = stop ? most : most * 0.8;
  eachTriangle(OUT, names, box, (ax, ay, az, bx, by, bz, cx, cy, cz, m, open, first, last) => {
    const c = cross([bx - ax, by - ay, bz - az], [cx - ax, cy - ay, cz - az]);
    const l = len(c);
    const n = mul(c, 1 / (l || 1));
    if (n[1] < -0.35) return;
    for (let i = Math.floor((l / 2) * per + rng()); i > 0; i--) {
      let [u, v] = [rng(), rng()];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const p = [ax + u * (bx - ax) + v * (cx - ax), ay + u * (by - ay) + v * (cy - ay), az + u * (bz - az) + v * (cz - az)];
      if (last < 700 || (old.size && old.has(`${Math.floor(p[0] / 5)},${Math.floor(p[2] / 5)},${Math.round(p[1] / 12)}`))) continue;
      const flat = ramp(0.28, 0.7, n[1]);
      const fold = 1 - ramp(0.22, 0.78, open);
      // Growth runs down the joints: the pattern is stretched along the height.
      const streak = noise(p[0] / 5.5, p[1] / 34, p[2] / 5.5) * 0.75 + noise(p[0] / 2.4 + 9, p[1] / 15, p[2] / 2.4) * 0.35;
      const lump = patch(p[0] + p[1] * 0.35, p[2] - p[1] * 0.3, 30, 2) + 0.4 * patch(p[0], p[2], 8, 4);
      const top = flat * ramp(-0.5, 0.1, lump + 0.25 * fold);
      const wall = (1 - flat) * ramp(0.06, 0.34, streak + 0.4 * fold) * (0.12 + 0.88 * ramp(0.15, 0.6, fold));
      const roll = rng();
      if (roll > Math.max(top, wall * 0.75)) continue;
      const seen = views(p, Math.max(from, first), 3);
      if (seen.n < 2 || barred(id, p)) continue;
      const g = ground && Math.abs(p[1] - stop.at[1]) < 3 ? ground.at(p[0], p[2]) : null;
      if (g && (Math.abs(g.y - p[1]) > 0.5 ? g.y > p[1] : g.busy || g.roof || PAVED.test(g.kind))) continue;
      if (blocks(p, 1, 1)) continue;
      if (id === "formation" && Math.hypot(p[0] - stop.at[0], p[2] - stop.at[2]) < stop.radius + 38 && Math.abs(p[1] - stop.at[1]) < 34) heath(p, n, flat, first, last);
      else if (seen.near > 80) far(p, n, flat, fold, seen.near, first, last);
      else hand(p, n, flat, fold, seen.near, first > (L.SHOWS_FROM[id] ?? 0) || last < 65535 ? [first, last] : undefined);
    }
  });

  /**
   * The formation is looked down on from 90 m and more, and small far trees set shoulder to shoulder there are so many
   * equal heads. So its crags carry what a windy top has: grass, bare twigs, ferns, low bushes of every size and a real
   * pine here and there, in thickets with bare rock between them.
   */
  function heath(p, n, flat, first, last) {
    const v = sight(p, Math.max(from, first), 1.5);
    if (!v.n || gapOf(p) < CLEAR + 1) return;
    const thick = ramp(-0.12, 0.4, patch(p[0] + p[1] * 0.3, p[2], 15, 9));
    const open = patch(p[0], p[2] + p[1] * 0.3, 5, 19) < -0.12 - 0.3 * thick;
    const roll = rng();
    const a = rng.range(0, 6.28);
    const set = (name, m, k = {}) => {
      const r = ctx.wake(name, p, Math.hypot(m[0], m[4], m[8]), v);
      if (r) bed.plant(name, m, { range: [Math.max(first, r[0]), Math.min(last, r[1])], ...FLAT, tint: tone(0.2, 1.32), phase: a, ...k });
      bed.note("heath");
    };
    const lie = (name, s, k) => set(name, lying(add(p, n, -0.04), mix(n, UP, 0.5), a, s), k);
    if (flat < 0.3) {
      if (roll < 0.24) { if (backed(p, n, 1.4)) set(rng.pick(["vine-b", "vine-d", "climb-a", "climb-b"]), against(add(p, n, 0.02), n, rng.range(0.6, 1.3), 0.8), { tint: ivy() }); }
      else if (roll < 0.4) lie(rng.pick(["tussock-dry", "tuft-dry", "scrub-a"]), rng.range(0.7, 1.5), { tint: straw() });
      else if (roll < 0.5) set("fern-wall", against(p, n, rng.range(0.9, 1.6), 0.6));
      return;
    }
    if (open) {
      if (roll < 0.2) lie(rng.pick(["tuft-dry", "tussock-dry"]), rng.range(0.6, 1.1), { tint: straw() });
      else if (roll < 0.3) lie(rng.pick(["moss-a", "moss-b"]), rng.range(1, 2));
      return;
    }
    if (roll < 0.36) { const dry = rng() < 0.4; lie(rng.pick(dry ? ["tussock-dry", "tuft-dry"] : ["tussock-a", "tussock-b", "silver-a", "tuft-b"]), rng.range(0.8, 1.6), dry ? { tint: straw() } : {}); }
    else if (roll < 0.5) lie("scrub-a", rng.range(0.8, 1.9), rng() < 0.4 ? { tint: [1.35, 1.1, 0.8] } : {});
    else if (roll < 0.5 + 0.2 * thick) lie(rng.pick(["rhodo-a", "azalea-b", "box-a"]), 0.55 + 1.2 * rng() ** 2, rng() < 0.45 ? { flags: 1 } : {});
    else if (roll < 0.8) lie(rng.pick(["fern-a", "fern-b", "fern-c"]), rng.range(0.8, 1.5));
    else if (roll < 0.83) lie("azalea-bloom", rng.range(0.6, 1.2));
    else if (roll < 0.87 + 0.05 * thick) {
      // On the side the flight comes from they stay low, so none stands before the rings of the floor.
      const { p: eye } = camera[1207];
      const before = (p[0] - stop.at[0]) * (eye[0] - stop.at[0]) + (p[2] - stop.at[2]) * (eye[2] - stop.at[2]) > 0;
      const s = (0.55 + 1.1 * rng() ** 1.4) * (before ? 0.55 : 1);
      if (!free(p, 1.9 * s) || gapOf(add(p, UP, 3 * s)) < CLEAR + 2 || blocks(p, 1.9 * s + 1, 2.6 * s) || crosses(add(p, UP, 1.6 * s), 1.9 * s)) return;
      const w = sight(p, Math.max(from, first), 4);
      bed.tree(rng.pick(cliffs), facing(add(p, UP, -0.14), [n[0] + rng.bell(0.4), n[2] + rng.bell(0.4)], s), { range: [Math.max(first, w.range[0]), Math.min(last, w.range[1])], tint: tone(0.16, 1.35), phase: p[0], whole: nearTo(p), coarse: true });
      claim(p, 1.7 * s);
      bed.note("heath pine");
    }
  }

  function far(p, n, flat, fold, d, first, last) {
    // First the dice, then the long look.
    const top = flat > 0.12;
    const many = top && d > 170 && flat > 0.7;
    const roll = rng();
    const share = top ? (many ? 0.34 : 0.85) * mood.trees * mix(1, 0.8, ramp(250, 600, d)) : mix(0.72, 0.34, ramp(110, 420, d));
    if (roll > share) return;
    const v = sight(p, Math.max(from, first), top ? 5 : 1.5);
    if (!v.n || v.near > 1200) return;
    d = v.near;
    const o = { range: [Math.max(first, v.range[0], 0), Math.min(last, v.range[1])], coarse: true, ...(d > (top ? 140 : 100) ? FLAT : {}) };
    const out = turned([n[0] + rng.bell(0.3), n[2] + rng.bell(0.3)]);
    if (top) {
      // They look a little larger the farther they stand, so a peak keeps its fur.
      const s = sized((0.17 + 0.24 * rng() ** 1.5) * mix(1, 1.5, ramp(150, 420, d)) * (rng() < 0.08 ? 1.5 : 1));
      if (drowned(p) || gapOf(add(p, UP, 9 * s)) < CLEAR + 3 || blocks(p, 1.6, 9 * s)) return;
      const l = rng.range(0.78, 1.16);
      const tint = toned([l * mood.tint[0] * rng.range(0.96, 1.08), l * mood.tint[1], l * mood.tint[2] * rng.range(0.9, 1)]);
      if (many) {
        bed.plant(rng.pick(["stand-a", "stand-b", "stand-c"]), facing(add(p, UP, -0.1), turned([rng.bell(1), rng.bell(1)]), sized(rng.range(0.75, 1.1) * mix(1, 1.35, ramp(200, 500, d)))), { ...o, tint, phase: Math.floor(rng() * 6) });
        bed.note("far stand");
        return;
      }
      const round = rng() < 0.3;
      const rust = round && patch(p[0], p[2], 45, 77) > 0.22 && rng() < 0.55;
      bed.plant(round ? rng.pick(["peak-round-a", "peak-round-b", "peak-scrub"]) : flat > 0.6 ? rng.pick(PEAKS) : rng.pick(["peak-b", "peak-d", "peak-g", "peak-h", "peak-scrub"]), facing(add(p, UP, -0.22), out, s), { ...o, tint: rust ? [1.9 * l, 0.85 * l, 0.5 * l] : tint, phase: Math.floor(rng() * 6) });
      bed.note("far tree");
      return;
    }
    // From a hundred metres on, one placing fills a whole joint or shelf.
    if (d > 105 && n[1] < 0.35 && rng() < 0.6 * mood.scrub) {
      const s = rng.range(0.8, 1.2) * mix(1, 1.4, ramp(160, 420, d));
      const joint = fold > 0.3 || rng() < 0.4;
      const l = Math.hypot(n[0], n[2]) || 1;
      if (backed(p, n, (joint ? 1.4 : 2.8) * s) && land(p[0] + (n[0] / l) * 3.5, p[2] + (n[2] / l) * 3.5) < p[1] - (joint ? 6 : 2)) {
        bed.plant(rng.pick(joint ? ["fringe-a", "fringe-b"] : ["shelf-a", "shelf-b"]), against(add(p, n, -0.1), n, s), { ...o, tint: toned(tone(0.16, 1.05)), phase: Math.floor(rng() * 6) });
        bed.note(joint ? "green joint" : "green shelf");
        return;
      }
    }
    const grown = mix(1.4, 2.2, ramp(80, 300, d));
    if (rng() < 0.4 * mood.scrub || n[1] > 0.3) {
      bed.plant(rng.pick(["peak-scrub", "peak-round-b", "peak-scrub", "peak-g", "peak-d"]), facing(add(p, n, -0.25), out, sized((0.11 + 0.2 * rng() ** 1.7) * mix(1, 1.6, ramp(140, 400, d)))), { ...o, tint: toned(tone(0.16, 1.05)), phase: Math.floor(rng() * 6) });
      bed.note("far tree on a face");
    } else if (d < 260 && backed(p, n, 1.4)) {
      bed.plant(rng.pick(["vine-b", "vine-d", "climb-a", "vine-b", "vine-a"]), against(add(p, n, 0.02), n, rng.range(0.7, 1.15) * Math.min(1.35, grown), 0.8), { ...o, ...FLAT, tint: toned(ivy()), phase: Math.floor(rng() * 6) });
      bed.note("far creeper");
    }
  }

  function hand(p, n, flat, fold, d, range) {
    const v = sight(p, from, d > 30 && flat > 0.3 ? 4 : 1.5, stop ? 150 : 0);
    if (!v.n) return;
    const within = ([a, b]) => ({ range: [Math.max(v.range[0], a, range?.[0] ?? 0), Math.min(v.range[1], b, range?.[1] ?? 65535)] });
    /** Small growth sets itself down in the frames it can be told in. */
    const set = (name, m, k = {}) => {
      const r = ctx.wake(name, p, Math.hypot(m[0], m[4], m[8]), v);
      if (r) bed.plant(name, m, { ...within(r), ...k });
    };
    // Small trees between the bushes; the great ones stand where the rock builder has marked their places.
    if (flat > 0.3 && d > 30 && rng() < (d < 60 ? 0.11 : 0.2) * mood.trees) {
      const s = rng.range(0.22, 0.42);
      if (gapOf(add(p, UP, 9 * s)) < CLEAR + 2 || blocks(p, 1.6, 9 * s) || crosses(add(p, UP, 5 * s), 3 * s)) return;
      // Nearer than sixty metres one sees that a peak's tree is only a few pictures.
      if (d < 60) {
        const k = rng.range(0.8, 1.35);
        if (!free(p, 1.3 * k)) return;
        bed.tree(rng.pick(cliffs), facing(add(p, UP, -0.14), [n[0] + rng.bell(0.3), n[2] + rng.bell(0.3)], k), { ...within([0, 65535]), tint: tone(0.12, 1.12), phase: p[0], clear: true, whole: nearTo(p), coarse: d > 34 });
        claim(p, 1.3 * k);
        bed.note("small pine");
        return;
      }
      if (drowned(p)) return;
      bed.plant(rng.pick(d < leafy(id) ? PEAKS : [...PEAKS, "peak-round-a", "peak-round-b"]), facing(add(p, UP, -0.2), [n[0] + rng.bell(0.3), n[2] + rng.bell(0.3)], s), { ...within([0, 65535]), tint: tone(0.16, 1.1), phase: p[0] });
      bed.note("small tree");
      return;
    }
    if (gapOf(p) < CLEAR + 1) return;
    const grown = mix(1, 1.9, ramp(28, 80, d));
    const a = rng.range(0, 6.28);
    const roll = rng();
    /** A bush; far off a small round tree does it better, whose leaves stay small. */
    const bush = (names, s, k = {}) => {
      if (d < leafy(id)) return lie(rng.pick(names), Math.min(1.5, s), k);
      set(rng.pick(["peak-round-a", "peak-round-b", "peak-scrub"]), facing(add(p, UP, -0.12), [n[0] + rng.bell(0.4), n[2] + rng.bell(0.4)], 0.17 * s), { tint: tone(0.16, 1.1), phase: a, ...k });
    };
    const lie = (name, s, k = {}) => set(name, lying(add(p, n, -0.03), mix(n, UP, flat > 0.4 ? 0.5 : 0.4), a, s), { tint: tone(0.16, 1.15), phase: a, ...k });
    const damp = clamp(0.55 - dot(n, sunAt(stop?.hold ?? 700)));
    if (flat < 0.12) {
      if (roll < 0.22 * mood.vines && n[1] < 0.25) {
        if (!backed(p, n, 1.6)) return;
        set(rng.pick(fold > 0.5 ? ["climb-a", "vine-b", "vine-d"] : ["climb-a", "climb-b", "vine-b", "vine-a"]), against(add(p, n, 0.0), n, rng.range(0.65, 1.1), 0.8), { ...FLAT, tint: ivy(), phase: a });
        bed.note("creeper");
      }
      else if (roll < 0.5) { bush(["scrub-a", "rhodo-a", "azalea-b"], rng.range(0.55, 1.05) * grown, FLAT); bed.note("bush in a joint"); }
      else if (roll < 0.78) { lie(rng.pick(["tussock-dry", "tuft-dry"]), rng.range(0.6, 1.05) * grown, { tint: straw(), ...FLAT }); bed.note("grass in a joint"); }
      else if (damp > 0.35) { set("fern-wall", against(p, n, rng.range(0.8, 1.4) * grown, 0.6), { ...FLAT, tint: tone(0.16, 1.1), phase: a }); bed.note("fern in a joint"); }
      return;
    }
    if (roll < 0.3) { bush(damp > 0.4 ? ["rhodo-a", "azalea-b", "box-a"] : ["rhodo-a", "scrub-a", "azalea-b"], rng.range(0.6, 1.25) * grown * mood.scrub ** 0.5, d > 55 ? FLAT : {}); bed.note("bush on a ledge"); }
    else if (roll < 0.62) { const dry = rng() < mood.dry; lie(rng.pick(dry ? ["tussock-dry", "tuft-dry"] : ["tussock-a", "tussock-b", "tuft-b"]), rng.range(0.6, 1.1) * grown, { ...(dry ? { tint: straw() } : {}), ...FLAT }); bed.note("grass on a ledge"); }
    else if (roll < 0.74 && damp > 0.25) { lie(rng.pick(["fern-a", "fern-b"]), rng.range(0.7, 1.2) * Math.min(1.3, grown), { ...FLAT }); bed.note("fern on a ledge"); }
    else if (roll < 0.84 && d < 50) { lie(rng.pick(["moss-a", "moss-b"]), rng.range(0.8, 1.9), { ...FLAT }); bed.note("moss"); }
    else if (Math.hypot(n[0], n[2]) > 0.4 && fold < 0.4 && rng() < 0.6 * mood.vines && backed(add(p, UP, -1.5), n, 1.4)) { set(rng.pick(id === "abode" ? ["vine-a", "vine-b", "vine-c", "vine-d"] : ["vine-a", "vine-b", "vine-d"]), against(add(p, [n[0], 0, n[2]], 0.05), n, rng.range(0.6, 1)), { tint: ivy(), phase: a }); bed.note("over a lip"); }
  }
}

// ---------------------------------------------------------------------------------------------------- level ground
const CLUMPS = {
  silver: { core: ["silver-a"], rim: ["tussock-b", "tussock-a", "tuft-b"], r: 1.7, s: [0.8, 1.25] },
  fern: { core: ["fern-b", "fern-a"], rim: ["fern-c", "fern-a", "moss-b"], r: 1.4, s: [0.9, 1.45] },
  azalea: { core: ["azalea-b", "azalea-bloom"], rim: ["rhodo-a", "box-a", "tuft-a"], r: 1.5, s: [0.9, 1.45] },
  bloom: { core: ["azalea-bloom"], rim: ["azalea-b", "tuft-a"], r: 1.6, s: [0.95, 1.5] },
  tussock: { core: ["tussock-a", "tussock-b"], rim: ["tuft-a", "tussock-dry", "tuft-b"], r: 1.3, s: [0.75, 1.25] },
  dry: { core: ["tussock-dry"], rim: ["tuft-dry", "tuft-dry", "tuft-a"], r: 1.1, s: [0.7, 1.15], straw: true },
  scrub: { core: ["scrub-a", "rhodo-b"], rim: ["tussock-dry", "tuft-a"], r: 1.2, s: [0.85, 1.25] },
};
/** What a stop's clumps are, by share. */
const MIX = {
  forge: { dry: 0.75, scrub: 0.25 },
  arena: { dry: 0.5, tussock: 0.25, scrub: 0.25 },
  mission: { azalea: 0.2, bloom: 0.12, tussock: 0.32, silver: 0.12, fern: 0.12, scrub: 0.12 },
  library: { silver: 0.24, tussock: 0.3, azalea: 0.14, fern: 0.18, bloom: 0.06, scrub: 0.08 },
  steles: { fern: 0.3, tussock: 0.35, dry: 0.15, azalea: 0.1, scrub: 0.1 },
  scroll: { silver: 0.2, tussock: 0.32, fern: 0.16, azalea: 0.2, dry: 0.12 },
  formation: { azalea: 0.3, tussock: 0.4, fern: 0.2, scrub: 0.1 },
  abode: { fern: 0.5, tussock: 0.22, azalea: 0.16, bloom: 0.12 },
  summit: { dry: 0.5, tussock: 0.3, scrub: 0.2 },
};

function floors(ctx) {
  const { id, stop, bed, rng, tone, straw, wake, mood, ground: g } = ctx;
  const R = stop.radius + 10;
  const [cx, cy, cz] = stop.at;
  const near = new Map();
  /** From how near a patch of 6 m is seen, once for all that grows in it. */
  const seenFrom = (x, z) => {
    const k = `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
    if (!near.has(k)) {
      const v = views([Math.floor(x / 6) * 6 + 3, cy, Math.floor(z / 6) * 6 + 3], ctx.from, 6);
      near.set(k, v.n > 1 ? v.near : 1e9);
    }
    return near.get(k);
  };
  const pavedAt = (x, z, r) => {
    for (let a = 0; a < 8; a++) {
      const q = g.at(x + Math.cos(a * 0.7854) * r, z + Math.sin(a * 0.7854) * r);
      if (q && PAVED.test(q.kind)) return a * 0.7854;
    }
    return -1;
  };
  const soil = (x, z) => {
    const q = g.at(x, z);
    return q && !q.busy && !q.roof && q.up > 0.55 && /soil|turf|gravel|cliff|boulder/.test(q.kind) && q.y > cy - 3 ? q : null;
  };
  const put = (name, q, x, z, s, o = {}) => {
    const p = [x, q.y - 0.03, z];
    if (gapOf(p) < CLEAR) return;
    const a = rng.range(0, 6.28);
    const [range, tint] = [wake(name, p, s), tone(0.15, 1.05)];
    if (range) bed.plant(name, lying(p, mix(q.n, UP, 0.4), a, s), { range, tint, phase: a, ...(/moss|sward|weeds|litter|tuft|tussock|fern|petals|joint/.test(name) ? FLAT : {}), ...o });
  };
  // Pools: ground that lies under the lawn with water over it.
  const bank = (x, z) => {
    let wet = 0;
    for (let a = 0; a < 8; a++) {
      const q = g.at(x + Math.cos(a * 0.7854) * 1.1, z + Math.sin(a * 0.7854) * 1.1);
      if (q && q.y < cy - 0.75) wet++;
    }
    return wet > 1 && wet < 7;
  };
  const share = Object.entries(MIX[id]);
  const pickClump = () => {
    let roll = rng();
    return CLUMPS[(share.find(([, s]) => (roll -= s) < 0) ?? share[0])[0]];
  };
  const middles = [];
  const crowded = (x, z, r) => middles.some((m) => Math.hypot(m[0] - x, m[1] - z) < (m[2] + r) * 0.74 + 0.15);
  const clump = (kind, x, z, r) => {
    middles.push([x, z, r]);
    const n = Math.max(3, Math.round(r * r * (kind.core[0] === "silver-a" ? 3.4 : 3.8)));
    const long = rng.range(0, 3.14);
    for (let k = 0; k < n; k++) {
      const a = k * 2.39996 + long;
      const d = r * Math.sqrt((k + 0.2) / n);
      const [u, v] = [Math.cos(a) * d * 1.25, Math.sin(a) * d * 0.75];
      const [px, pz] = [x + u * Math.cos(long) - v * Math.sin(long) + rng.bell(0.1), z + u * Math.sin(long) + v * Math.cos(long) + rng.bell(0.1)];
      const w = soil(px, pz);
      if (!w || pavedAt(px, pz, 0.35) >= 0) continue;
      const name = rng.pick(d / r > 0.62 ? kind.rim : kind.core);
      put(name, w, px, pz, rng.range(...kind.s) * mix(1.1, 0.72, d / r), /dry/.test(name) ? { tint: straw() } : {});
    }
    bed.note("clump");
  };
  // Clumps, most of them against stones, walls and rims, where no scythe and no foot comes.
  const tries = (2 * R) ** 2 / 1.3;
  for (let i = 0; i < tries; i++) {
    const [x, z] = [cx + rng.range(-R, R), cz + rng.range(-R, R)];
    const q = soil(x, z);
    if (!q) continue;
    const d = seenFrom(x, z);
    if (d > 150) continue;
    const tight = 1 - ramp(0.3, 2.4, q.wall);
    const wild = patch(x, z, 12, 5);
    if (rng() > (0.10 + 0.8 * ramp(-0.12, 0.32, wild) + 0.4 * tight) * mood.lawn * mix(1, 0.55, ramp(60, 120, d))) continue;
    const kind = pickClump();
    const r = kind.r * rng.range(0.6, 1.25) * mix(1, 1.25, ramp(50, 110, d));
    if (crowded(x, z, r) || pavedAt(x, z, r * 0.5) >= 0) continue;
    clump(kind, x, z, r);
  }
  // The turf itself, reeds at the water, and what creeps over the stone's edge.
  for (let gz = cz - R; gz < cz + R; gz += 0.75) for (let gx = cx - R; gx < cx + R; gx += 0.75) {
    const [x, z] = [gx + rng() * 0.75, gz + rng() * 0.75];
    const q = soil(x, z);
    if (!q) continue;
    const d = seenFrom(x, z);
    if (d > 130) continue;
    const thin = mix(1, 0.35, ramp(45, 110, d));
    if (/library|abode/.test(id) && q.y > cy - 0.5 && bank(x, z)) {
      if (rng() < 0.62) { put(rng.pick(["silver-a", "tussock-b", "tussock-b", "tuft-b", "fern-b"]), q, x, z, rng.range(0.8, 1.3)); bed.note("reeds"); }
      continue;
    }
    if (q.y < cy - 0.9 && /soil/.test(q.kind)) continue;
    const side = pavedAt(x, z, 0.45);
    if (side >= 0) {
      if (d > 75 || rng() > 0.8 || patch(x, z, 3, 41) < -0.4) continue;
      let t = 0;
      while (t < 0.55 && !PAVED.test(g.at(x + Math.cos(side) * t, z + Math.sin(side) * t)?.kind ?? "paving")) t += 0.05;
      const e = [x + Math.cos(side) * (t - 0.04), z + Math.sin(side) * (t - 0.04)];
      const stone = g.at(e[0] + Math.cos(side) * 0.2, e[1] + Math.sin(side) * 0.2);
      const y = Math.max(q.y, Math.min(q.y + 0.14, stone?.y ?? q.y));
      if (gapOf([e[0], y, e[1]]) < CLEAR) continue;
      if (rng() < 0.72) bed.plant(rng.pick(["rim-a", "rim-b"]), against([e[0], y - 0.02, e[1]], [Math.cos(side), 0, Math.sin(side)], rng.range(0.55, 1.1)), { range: wake("rim-a", [e[0], y, e[1]], 0.8) ?? [1, 0], ...FLAT, tint: tone(0.16, 1.05), phase: x });
      else put(rng.pick(["fern-c", "tuft-a", "moss-b", "weeds-b"]), q, x, z, rng.range(0.7, 1.2));
      bed.note("over the stone's edge");
      continue;
    }
    if (id === "abode" && rng() < 0.38 && !blocks([x, q.y, z], 1.1, 0.5)) {
      put(rng.pick(["carpet-a", "carpet-b"]), q, x, z, rng.range(0.75, 1.15), { ...FLAT, tint: tone(0.16, 1.25) });
      bed.note("carpet");
    }
    const open = patch(x, z, 6, 51);
    const tight = 1 - ramp(0.1, 1.4, q.wall);
    const roll = rng();
    const lush = clamp(0.32 + 0.9 * open) * mood.lawn * thin;
    if (roll < lush * 0.62) { put(rng.pick(mood.dry > 0.6 ? ["tuft-dry", "sward-a"] : ["sward-a", "sward-a", "tuft-a", "tuft-b"]), q, x, z, rng.range(0.6, 1.15)); bed.note("turf"); }
    else if (roll < lush * 0.62 + (0.05 + 0.1 * tight) * thin && d < 70) { put(rng.pick(["moss-a", "moss-b", "moss-c", "weeds-b"]), q, x, z, rng.range(0.7, 1.7)); bed.note("moss"); }
    else if (roll > 0.97 && d < 60) { put(rng.pick(["litter-a", "litter-b"]), q, x, z, rng.range(0.7, 1.2)); bed.note("litter"); }
    else if (tight > 0.6 && rng() < 0.3 * thin) { put(rng.pick(["fern-a", "fern-c", "tussock-a", "rhodo-a"]), q, x, z, rng.range(0.6, 1.1)); bed.note("at a stone's foot"); }
  }
  /** Where people walk nothing gets old: 0 is the middle of the way. */
  const worn = (x, z) => {
    const a = (stop.yaw * Math.PI) / 180;
    const [dx, dz] = [x - cx, -(z - cz)];
    const [px, py] = [dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a)];
    if (id === "steles") return Math.abs(px) < 7.4 && py < 22 ? 0.12 : 1;
    if (id === "scroll") return 0.35 + 0.65 * ramp(14, 24, Math.max(Math.abs(px), Math.abs(py - 2) * 1.2));
    if (id === "mission") return 0.4 + 0.6 * ramp(16, 34, Math.hypot(px, py + 8));
    if (id === "arena" || id === "summit") return 0.3 + 0.7 * ramp(17, 32, Math.hypot(px, py));
    return 0.8;
  };
  // Laid stone: weeds in the joints, moss and leaves in the corners where no foot goes.
  for (let gz = cz - R; gz < cz + R; gz += 0.85) for (let gx = cx - R; gx < cx + R; gx += 0.85) {
    const [x, z] = [gx + rng() * 0.85, gz + rng() * 0.85];
    const q = g.at(x, z);
    if (!q || q.busy || q.roof || q.up < 0.85 || !PAVED.test(q.kind)) continue;
    const d = seenFrom(x, z);
    if (d > 62) continue;
    const tight = 1 - ramp(0.1, 1.5, q.wall);
    // Lines of growth, not dots: the joints between old repairs.
    const seam = 1 - ramp(0.02, 0.09, Math.abs(patch(x, z, 9, 31)));
    const roll = rng();
    const chanceHere = (tight * 0.5 + seam * 0.22 + 0.008) * (id === "forge" ? 0.5 : 1) * worn(x, z);
    const lay = (name, s) => { if (gapOf([x, q.y, z]) > CLEAR) bed.plant(name, lying([x, q.y - 0.01, z], q.n, roll * 700, s), { range: wake(name, [x, q.y, z], s) ?? [1, 0], ...FLAT, tint: tone(0.16, 1.05), phase: x }); };
    if (roll < chanceHere * 0.52) { lay(rng.pick(tight > 0.4 ? ["joint-a", "joint-b", "weeds-a", "tuft-a"] : ["joint-a", "joint-b"]), rng.range(0.6, 1.15)); bed.note("joint"); }
    else if (roll < chanceHere * 0.72 && tight > 0.6 && worn(x, z) > 0.5) { lay(rng.pick(["moss-a", "moss-b"]), rng.range(0.35, 0.8)); bed.note("moss on stone"); }
    else if (roll < chanceHere && tight > 0.2) { lay(rng.pick(["litter-a", "litter-b"]), rng.range(0.6, 1.0)); bed.note("litter"); }
  }
}

// ---------------------------------------------------------------------------------------------------- what is set by name
/** Sets a tree at a point of the stop's plan. dir: where it leans, in the plan. */
function hero({ bed, plan, way, ground, claim, say, rng, tone }, name, x, y, dir, s, o = {}) {
  const p = plan(x, y);
  const g = ground.at(p[0], p[2]);
  const foot = [p[0], (o.y ?? g?.y ?? p[1]) - (o.sink ?? 0.15), p[2]];
  const tall = { "cherry-old": 7, "cherry-small": 4.4, "hero-guest": 7, "hero-abyss": 6, "hero-tall": 11, "hero-wide": 6, "mid-g": 7, "mid-h": 4.6, "bamboo-tall-a": 8, "bamboo-tall-b": 6 }[name] ?? 6;
  const gap = Math.min(...[0.3, 0.6, 1].map((t) => gapOf(add(foot, UP, tall * s * t))));
  const over = crosses(add(foot, UP, tall * s * 0.7), 2.2 * s);
  say(`  ${name} at plan ${x},${y}: ${g?.kind ?? "no ground"} y ${foot[1].toFixed(1)}, flight ${gap.toFixed(1)} m${over ? `, before ${over.id}` : ""}${g?.busy ? ", something stands there" : ""}`);
  const tint = o.tint ?? tone(0.06, 1.1);
  if (/bamboo|pot/.test(name)) bed.plant(name, facing(foot, way(...dir), s), { tint, phase: x + y });
  else bed.tree(name, facing(foot, way(...dir), s), { tint, phase: x + y, cast: true });
  claim(foot, (o.r ?? 2.2) * s);
  bed.note("hero");
  void rng;
  return foot;
}
/** Wide old pines held out from walls the flight passes: n of them for the view at frame f, each where its rock faces it. */
function feature(ctx, f, many, ids, { min = 26, max = 95, size = [0.85, 1.3], cone = 0.5, tint = 1.1, gap = 13 } = {}) {
  const { id, bed, rng, tone, free, claim } = ctx;
  ctx.roots ??= rootsOf(id, rng, ctx.names);
  const { p: eye } = camera[f - 1];
  const d = look(camera[f - 1]);
  const fit = ctx.roots.filter((r) => r.size > 0.9 && !barred(id, r.p)).map((r) => {
    const v = sub(r.p, eye);
    const l = len(v);
    const face = -(v[0] * r.n[0] + v[2] * r.n[2]) / Math.hypot(v[0], v[2]) / (Math.hypot(r.n[0], r.n[2]) || 1);
    return { r, ok: l > min && l < max && dot(v, d) / l > Math.cos(cone) && (face > 0.05 || r.n[1] > 0.7) && !drowned(r.p), score: r.r + Math.max(0, face) * 0.6 + Math.min(r.size, 4) * 0.14 - l / 200 };
  }).filter((c) => c.ok).sort((a, b) => b.score - a.score);
  let n = 0;
  const mine = (ctx.featured ??= []);
  for (const { r } of fit) {
    if (n === many) break;
    const s = rng.range(...size);
    if (mine.some((q) => len(sub(q, r.p)) < gap) || gapOf(add(r.p, UP, 4 * s)) < CLEAR + 4 * s || blocks(r.p, 3 * s + 1.6, 6.5 * s) || crosses(add(r.p, UP, 4 * s), 3.2 * s) || !free(r.p, 3 * s)) continue;
    bed.tree(ids[n % ids.length], facing(add(r.p, UP, -0.2), [r.n[0], r.n[2]], s), { tint: tone(0.1, tint), phase: r.p[0], range: whileSeen(r, ctx.from), whole: nearTo(r.p), coarse: true });
    mine.push(r.p);
    claim(r.p, 2.6 * s);
    n++;
    bed.note("feature pine");
  }
  ctx.say(`  ${n} of ${many} pines held out for frame ${f}`);
}

const HEROES = {
  forge(c) {
    feature(c, 292, 5, ["snag-a", "mid-d", "mid-f"], { tint: 0.9, max: 130 });
    feature(c, 345, 5, ["mid-g", "snag-a", "hero-abyss", "mid-d"], { tint: 0.9, max: 130, cone: 0.6 });
    feature(c, 392, 5, ["mid-f", "snag-a", "mid-d"], { tint: 0.9, max: 130, cone: 0.6 });
  },
  arena(c) {
    // Bent by the same wind as the banners, on the rim beyond them.
    feature(c, 440, 7, ["mid-f", "hero-abyss", "mid-c"], { max: 210, size: [0.95, 1.5], gap: 15 });
    feature(c, 480, 7, ["hero-abyss", "mid-g", "mid-c", "mid-f"], { max: 160, size: [0.9, 1.35], gap: 14 });
    feature(c, 512, 6, ["mid-f", "mid-c"], { max: 130, size: [0.8, 1.2], cone: 0.6, gap: 12 });
    feature(c, 560, 4, ["mid-c", "hero-abyss"], { max: 120 });
  },
  mission(c) {
    // A pair of old pines on the lawn beside the stair, and jars with trees at the wall's ends.
    hero(c, "hero-wide", 44.5, -27, [0.9, -0.4], 1.12);
    hero(c, "hero-guest", 41, -38, [0.8, -0.6], 0.86);
    hero(c, "mid-a", -44, -14, [-0.9, 0.2], 1.2);
    for (const [x, y, s] of [[12.6, -37.2, 1], [22.8, -36.4, 0.9], [-12.6, -37.2, 1], [-22.8, -36.4, 0.9]]) {
      const foot = hero(c, "pot", x, y, [1, 0], s, { sink: 0, r: 0.6, tint: [1, 1, 1] });
      c.bed.tree(s > 0.95 ? "mid-e" : "mid-c", facing(add(foot, UP, 0.5 * s), c.way(Math.sign(x), -0.3), 0.36 * s), { tint: c.tone(0.05, 1.25), phase: x });
    }
    feature(c, 560, 8, ["mid-f", "hero-abyss", "mid-c"], { max: 170, size: [0.95, 1.45], gap: 14 });
    feature(c, 700, 6, ["mid-f", "mid-a", "mid-c"], { max: 120, cone: 0.6 });
  },
  library(c) {
    hero(c, "cherry-old", 19, -25, [0.7, -0.5], 1.05, { r: 3.4 });
    hero(c, "cherry-small", 27.5, -20, [0.8, 0.4], 1.25);
    hero(c, "cherry-small", -35, -20, [-0.7, -0.4], 1.2);
    hero(c, "hero-wide", -40, -4, [-0.9, -0.2], 1.0, { r: 3.4 });
    hero(c, "hero-guest", 38, -6, [0.8, -0.5], 0.95, { r: 3 });
    // Two groves, dense inside and frayed at the rim.
    const grove = (x, y, w, d, n) => {
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996;
        const q = Math.sqrt((i + 0.3) / n);
        const [px, py] = [x + Math.cos(a) * q * w, y + Math.sin(a) * q * d];
        const p = c.plan(px, py);
        const g = c.ground.at(p[0], p[2]);
        if (!g || g.busy || PAVED.test(g.kind) || g.y < c.stop.at[1] - 0.6 || g.up < 0.6) continue;
        c.bed.plant(q > 0.75 ? "bamboo-tall-b" : c.rng.pick(["bamboo-tall-a", "bamboo-tall-a", "bamboo-tall-b"]), facing([p[0], g.y - 0.1, p[2]], [c.rng.bell(1), c.rng.bell(1)], c.rng.range(0.85, 1.2)), { tint: mul([1, 1, 1], c.rng.range(0.85, 1.12)), phase: px });
        c.claim([p[0], g.y, p[2]], 0.9);
        c.bed.note("bamboo");
      }
    };
    grove(-36, 16, 7, 9, 26);
    grove(34, 9, 7, 8, 24);
    grove(30, 28, 8, 5, 16);
    grove(-25, 29, 7, 4, 14);
    feature(c, 720, 7, ["mid-f", "mid-h", "hero-abyss", "mid-g"], { max: 190, size: [0.95, 1.45], gap: 14 });
    feature(c, 690, 4, ["mid-f", "mid-c"], { max: 260, size: [1, 1.5], gap: 14 });
  },
  steles(c) {
    const note = JSON.parse(fs.readFileSync("scripts/stage/plants/groves.json", "utf8"));
    const names = ["cypress-a", "cypress-b", "cypress-c"];
    note.cypresses.forEach(([x, , z], i) => {
      const g = c.ground.at(x, z);
      const p = [x, (g?.y ?? 185.5) - 0.12, z];
      const s = c.rng.range(0.86, 1.1);
      const gap = Math.min(...[4, 8, 12, 15].map((h) => gapOf(add(p, UP, h * s))));
      if (gap < CLEAR + 1.6) return c.say(`  no cypress ${i}: flight ${gap.toFixed(1)} m`);
      // Each its own green: some nearly blue, some already bronze. No limb hangs before a stele's letters.
      const old = c.rng.range(0, 1);
      const green = mix([0.80, 0.92, 0.98], [1.12, 0.94, 0.72], old);
      c.bed.tree(names[(i * 2 + (i >> 1)) % 3], facing(p, [c.rng.bell(1), c.rng.bell(1)], s), { tint: mul(green, c.rng.range(0.86, 1.06)), wood: [1, 1, 1], phase: i * 1.7, clearOf: (m) => crosses([m[3], m[7] + 0.6 * s, m[11]], 1.0 * s) });
      c.claim(p, 2);
      c.bed.note("cypress");
    });
    // The stele builder's note (groves.json) gives both. The crown of the ginkgo: loose clouds of small gold leaves on every branch end and a few between them, with sky in the gaps.
    const { trunk, branch_ends: ends } = note.ginkgo;
    const put = (p, s) => {
      if (gapOf(p) < CLEAR + s) return;
      const a = c.rng.range(0, 6.28);
      const l = c.rng.range(0.92, 1.1) * mix(0.86, 1.06, clamp((p[1] - trunk[1] - 7) / 16));
      const [name, at, tint] = [c.rng.pick(["gold-a", "gold-b", "gold-c"]), facing(p, [Math.cos(a), Math.sin(a)], s), [l, l * c.rng.range(0.94, 1.05), l]];
      c.bed.plant(name, at, { tint, phase: a, flags: c.rng() < 0.45 ? 1 : 0, range: [0, 1459] });
      // Gold leaves throw back most of what falls on them. By moonlight, seen from the summit, that made the tree shine as
      // if it were lit; the eye sees no yellow then.
      c.bed.plant(name, at, { tint: [tint[0] * 0.3, tint[1] * 0.34, 1.9], phase: a, flags: 0, range: [1460, 65535] });
      c.bed.note("gold");
    };
    for (const [x, y, z] of ends) {
      const out = unit([x - trunk[0], 0.35 * (y - trunk[1] - 12), z - trunk[2]]);
      put([x, y + 0.15, z], c.rng.range(1.0, 1.5));
      if (c.rng() < 0.6) put(add(add([x, y, z], out, c.rng.range(-0.8, 1.2)), [c.rng.bell(0.9), c.rng.range(-0.8, 1.1), c.rng.bell(0.9)]), c.rng.range(0.8, 1.35));
    }
    feature(c, 900, 7, ["mid-f", "hero-abyss", "mid-a"], { max: 170, size: [0.95, 1.4], gap: 14 });
    feature(c, 700, 6, ["mid-f", "mid-c"], { max: 330, size: [1.1, 1.6], gap: 15 });
  },
  scroll(c) {
    hero(c, "hero-guest", 25.5, 30, [0.95, -0.15], 1.5, { r: 3 });
    hero(c, "mid-c", 29.5, 25.5, [0.9, 0.3], 0.9);
    hero(c, "mid-a", 36, -16, [0.8, -0.6], 0.95);
    for (const [x, y, s] of [[-33, 9, 1], [-34.5, 12, 1.1], [-36, 7, 0.9], [-32, 14.5, 1], [-35, 16, 0.85], [-33.5, 4, 0.8], [-31.5, 26, 1], [-28.5, 28, 0.9], [39.5, 11, 0.8], [41.5, 8.5, 0.7]]) hero(c, c.rng() < 0.6 ? "bamboo-tall-a" : "bamboo-tall-b", x, y, [1, 0], s, { r: 0.9, tint: [1, 1, 1] });
    feature(c, 1040, 7, ["mid-h", "hero-abyss", "mid-g", "mid-f"], { max: 200, size: [0.95, 1.5], gap: 14 });
    feature(c, 1140, 4, ["mid-c", "mid-f"], { max: 120, cone: 0.6 });
  },
  formation(c) {
    feature(c, 1208, 12, ["mid-f", "hero-abyss", "mid-g", "mid-h"], { max: 260, size: [1.0, 1.6], gap: 11, cone: 0.6 });
    feature(c, 1165, 5, ["mid-f", "hero-abyss"], { max: 220, size: [1, 1.5], gap: 14 });
  },
  abode(c) {
    // The cherry with the lanterns under it.
    const p = [176.6, 0, -1357.3];
    const g = c.ground.at(p[0], p[2]);
    c.say(`  cherry on ${g?.kind} ${g?.y}`);
    const foot = [p[0], (g?.y ?? 250) - 0.12, p[2]];
    const stand = facing(foot, c.way(0.5, -0.8), 1);
    c.bed.tree("cherry-gate", stand, { tint: [1.08, 1, 1.02], phase: 2, cast: true, wood: [1.5, 1.4, 1.35] });
    c.claim(foot, 3.4);
    c.bed.note("hero");
    // Three paper lanterns in its boughs; lamps-plants.json has their light.
    const lit = [];
    // Each hangs from a great limb on the side the flight comes from, where there is free air under it.
    const eye = camera[1389].p;
    const boughs = cherry(CHERRIES.find((q) => q.id === "cherry-gate")).limbs.flatMap((l) => [0.55, 0.7, 0.85].map((t) => apply(stand, along(l, t).p)));
    const hooks = [];
    for (const q of boughs.filter((b) => b[1] - foot[1] > 2.9 && Math.hypot(b[0] - foot[0], b[2] - foot[2]) > 1.1).sort((a, b) => Math.abs(a[1] - foot[1] - 4) - Math.abs(b[1] - foot[1] - 4) + 0.6 * (len(sub(a, eye)) - len(sub(b, eye))))) if (hooks.length < 3 && hooks.every((h) => len(sub(h, q)) > 2.2)) hooks.push(q);
    for (const at of hooks) {
      const [dx, , dz] = sub(at, foot);
      c.bed.plant("paper-lantern", facing(at, [dz, dx], 1), { tint: [1, 1, 1], phase: dx });
      lit.push({ position: add(at, UP, -0.35).map((v) => Number(v.toFixed(2))), color: [118, 53, 18], reach: 8.5, size: 0.4, flicker: 0.05 });
    }
    fs.writeFileSync(`${OUT}/lamps-plants.json`, JSON.stringify(lit));
    hero(c, "hero-guest", -40, -22, [-0.8, -0.6], 1.0);
    hero(c, "mid-a", 30, -30, [0.7, -0.6], 1.0);
    for (const [x, y, k] of [[-34, 14, 1], [-36, 11, 0.9], [-37.5, 15, 1.05], [-33.5, 17.5, 0.85], [-39, 9, 0.8], [33, 14, 0.9], [35, 11.5, 0.8]]) hero(c, c.rng() < 0.6 ? "bamboo-tall-a" : "bamboo-tall-b", x, y, [1, 0], k, { r: 0.9, tint: [1.1, 1.1, 1.05] });
    feature(c, 1340, 6, ["mid-h", "mid-g", "hero-abyss"], { max: 170, size: [0.8, 1.3], cone: 0.6 });
    feature(c, 1445, 5, ["hero-abyss", "mid-c"], { max: 110, size: [0.7, 1.1], cone: 0.6 });
  },
  summit(c) {
    hero(c, "hero-guest", -39.6, 3.5, [-0.95, 0.35], 1.55, { r: 3 });
    feature(c, 1540, 7, ["mid-h", "hero-abyss", "mid-g"], { max: 170, size: [0.8, 1.25], gap: 12 });
    feature(c, 1600, 4, ["mid-c", "mid-a"], { max: 130, size: [0.7, 1.1] });
  },
};

const AFTER = {
  steles({ bed, rng, ground, wake }) {
    // Gold on the ground, thickest under the crown, thinner down the aisle and against its curbs.
    const [tx, tz] = [-7.67, -933.92];
    for (let i = 0; i < 520; i++) {
      const a = i * 2.39996;
      const d = i < 260 ? 17 * Math.sqrt((i + 1) / 260) : 14 + 46 * rng();
      const b = i < 260 ? a : rng.range(-0.62, 0.62) + Math.atan2(28.7, 12.7);
      const [x, z] = [tx + Math.cos(b) * d, tz + Math.sin(b) * d];
      const q = ground.at(x, z);
      if (!q || q.busy || q.roof || q.up < 0.75) continue;
      bed.plant("petals-a", lying([x, q.y + 0.006, z], q.n, a, rng.range(0.9, 1.7)), { range: wake("petals-a", [x, q.y, z], 1.3) ?? [1, 0], ...FLAT, tint: mul([1.5, 0.95, 0.07], rng.range(0.8, 1.1)), phase: 0 });
      bed.note("fallen gold");
    }
  },
  formation({ stop, bed, rng, tone, ground, wake }) {
    // The mountain takes the plaza back from its rim: tongues of moss, grass and ivy over the outer stones.
    const [cx, cy, cz] = stop.at;
    for (let i = 0; i < 1500; i++) {
      const a = i * 2.39996;
      const creep = ramp(-0.25, 0.4, noise(Math.cos(a) * 7, Math.sin(a) * 7, 4.2)) * 6.5;
      const d = 52.2 - creep * rng() ** 1.6;
      const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
      const q = ground.at(x, z);
      if (!q || q.busy || q.roof || q.up < 0.7 || Math.abs(q.y - cy) > 1.5) continue;
      const roll = rng();
      const t = rng.range(0, 6.28);
      const name = roll < 0.3 ? rng.pick(["moss-a", "moss-b"]) : roll < 0.66 ? rng.pick(["tuft-a", "sward-a", "tussock-a", "tussock-dry"]) : rng.pick(["rhodo-a", "azalea-b", "box-a", "scrub-a", "silver-a", "fern-b"]);
      // Bushes only outside the rail, and with gaps one sees the rock through.
      if (roll > 0.66 && (d < 50 || patch(x, z, 4, 23) < 0.02)) continue;
      bed.plant(name, lying([x, q.y - 0.02, z], q.n, t, rng.range(0.8, 1.7) * (roll < 0.3 ? 1.6 : 1)), { range: wake(name, [x, q.y, z], 1.2) ?? [1, 0], ...(roll < 0.66 ? FLAT : {}), tint: tone(0.18, 1.1), phase: t });
      bed.note("over the plaza's rim");
    }
  },
  abode({ bed, rng, ivy, wake }) {
    // Curtains round the moon gate, from its hood and from the ledges beside it.
    const g = [197.2, 259, -1361.8];
    const p0 = L.stopPoint(L.stopOf("abode"), 0, -38);
    const n = unit([p0[0] - g[0], 0, p0[2] - g[2]]);
    const side = [-n[2], 0, n[0]];
    const rock = [];
    eachTriangle(OUT, /^rock-abode\./, [g[0] - 18, 250, g[2] - 18, g[0] + 18, 300, g[2] + 18], (ax, ay, az, bx, by, bz, cx, cy, cz) => rock.push([(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3]));
    for (let i = 0; i < 24; i++) {
      const u = rng.range(-14, 14);
      const h = Math.abs(u) < 6.2 ? rng.range(8.2, 16) : rng.range(2.5, 17);
      const at = add(add(g, side, u), UP, h);
      // The rock's skin there: the point nearest to the line out of the wall.
      let best = null;
      for (const q of rock) {
        const v = sub(q, at);
        const along = dot(v, n);
        const off = Math.hypot(dot(v, side), v[1]);
        if (off < 0.75 && (!best || along > best.along)) best = { along, q };
      }
      if (!best || Math.abs(best.along) > 9 || barred("abode", best.q)) continue;
      bed.plant(rng.pick(["vine-a", "vine-b", "vine-b", "vine-c", "vine-d"]), against(add(at, n, best.along + 0.03), n, rng.range(0.6, 1.05)), { range: wake("vine-b", at, 0.8) ?? [1, 0], tint: ivy(), phase: u });
      bed.note("curtain at the gate");
    }
  },
};

// The green country (scripts/stage/green) sets its growth by the same rules.
export { barred, blocks, crosses, gapOf };
