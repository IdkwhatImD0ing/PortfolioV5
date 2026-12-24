// More green on the rock that stands along the flight. The rock is read in lumps of four metres, and each is asked what
// a gardener would ask: is there a shelf where soil can lie, a joint where water comes down, a lip to hang over? There
// something grows. Where the stone is sheer and smooth it stays bare, and whole faces stay barer than others.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { INSTANCE, readPack } from "../pack-lib.mjs";
import { eachTriangle } from "../plants/ground.mjs";
import { chance } from "../plants/lib.mjs";
import { barred, blocks, crosses, gapOf } from "../plants/stops.mjs";
import { clamp, ramp } from "./cover.mjs";
import { waves } from "./land.mjs";
import { CROWN } from "./outcrops.mjs";
import { camera, cloudTop, halfAt, rockMaps } from "./sight.mjs";

const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const { HEIGHTS: H } = await import(pathToFileURL(path.resolve("src/stage/passes/air/standin.ts")).href);
const { MATERIALS } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
const ROCK = new Set(MATERIALS.flatMap((m, i) => (/^(cliff|cliff_far|crag|boulder|soil|turf)$/.test(m.name) ? [i] : [])));
const CELL = 4;
/** Nearer than this one sees leaves, and what grows there was set by hand (plants/stops.mjs). */
const NEAREST = 47;
/** Nearer than this a small pine on a head or a ledge looks like a toy, and shrubs grow there. */
const TOYS = 105;
/** As far as this the rock is green too where only a turned view looks (free look), metres. It grows larger there, and less of it. */
const ASIDE = 640;

export function clingTo({ dir, rock, say, index }) {
  const rng = chance(9091);
  const maps = rockMaps(rock);
  const land = (x, z, half) => {
    const [i, j] = [Math.floor((x - H.x) / H.texel), Math.floor((z - H.z) / H.texel)];
    if (i < 0 || j < 0 || i >= H.size || j >= H.size) return -300;
    const k = j * H.size + i;
    return (half === 0.5 ? Math.min(maps[k], maps[H.size * H.size + k]) : maps[half * H.size * H.size + k]) * H.step + H.base;
  };
  const frames = camera(dir);
  const eyes = [];
  for (let f = 104; f <= 1729; f += 9) {
    const { p, q } = frames[f - 1];
    const d = [-2 * (q[0] * q[2] + q[3] * q[1]), -(1 - 2 * (q[0] ** 2 + q[1] ** 2))];
    const l = Math.hypot(...d);
    eyes.push({ f, p, d: d.map((v) => v / l), half: halfAt(f), round: L.STOPS.some((s) => Math.abs(s.hold - f) < 5) || f % 63 === 0 });
  }

  // ---- the rock in lumps
  const cells = new Map();
  const key = (x, y, z) => (Math.floor(x / CELL) + 1024) * 4194304 + (Math.floor(z / CELL) + 1024) * 1024 + Math.floor(y / CELL) + 256;
  for (const name of ["later", "forge", "arena", "mission", "library", "steles", "scroll", "formation", "abode", "summit", "range", "range-back"]) eachTriangle(dir, new RegExp(`^rock-${name}\\.spk$`), [-1500, 10, -2300, 1500, 480, 120], (ax, ay, az, bx, by, bz, cx, cy, cz, m, open, from, last) => {
    if (!ROCK.has(m)) return;
    // Nothing stands there before its rock does.
    const first = Math.max(from, L.showsFrom(`rock-${name}`) + 3);
    const [x, y, z] = [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3];
    const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const a = Math.hypot(...n) / 2;
    if (a < 1e-4) return;
    const k = key(x, y, z);
    let c = cells.get(k);
    if (!c) cells.set(k, (c = { a: 0, n: [0, 0, 0], p: [0, 0, 0], o: 0, up: 0, u: [0, 0, 0], first, last }));
    c.a += a;
    for (let i = 0; i < 3; i++) c.n[i] += n[i] / 2;
    c.p[0] += x * a;
    c.p[1] += y * a;
    c.p[2] += z * a;
    c.o += open * a;
    c.first = Math.min(c.first, first);
    c.last = Math.max(c.last, last);
    if (n[1] > 1.2 * a) {
      c.up += a;
      c.u[0] += x * a;
      c.u[1] += y * a;
      c.u[2] += z * a;
    }
  });
  say(`${cells.size} lumps of rock along the flight`);
  for (const c of cells.values()) {
    c.p = c.p.map((v) => v / c.a);
    c.o /= c.a;
    if (c.up) c.u = c.u.map((v) => v / c.up);
    const l = Math.hypot(...c.n) || 1;
    c.n = c.n.map((v) => v / l);
  }
  // What grows there already.
  const grown = new Map();
  for (const f of fs.readdirSync(dir).filter((q) => /^plants-(?!green|cling).*\.spk$/.test(q))) {
    const pack = readPack(path.join(dir, f));
    const I = pack.words("instances");
    const F = new Float32Array(I.buffer);
    const wide = pack.head.meshes.map((m) => (/^(peak|stand|fringe|shelf|vine|climb|forest|grove|round-tree|mid|cliff|hero)/.test(m.name) ? (/stand|fringe|grove/.test(m.name) ? 9 : /mid|hero/.test(m.name) ? 12 : 4) : 0));
    for (let i = 0; i < I.length; i += 20) {
      if (!wide[I[i + 12]] || I[i + 13] & INSTANCE.hidden) continue;
      const k = key(F[i + 3], F[i + 7] + 0.5, F[i + 11]);
      grown.set(k, (grown.get(k) ?? 0) + wide[I[i + 12]] * Math.min(1, F[i + 17] * (/^(vine|climb)/.test(pack.head.meshes[I[i + 12]].name) ? 1 : 3)));
    }
  }

  // ---- from where it is seen
  const looks = new Map();
  const sight = (p, h) => {
    const k = p.map((v, i) => Math.floor(v / (i === 1 ? 5 : 7))).join();
    if (looks.has(k)) return looks.get(k);
    const q = [p[0] + h[0] * 2.5, p[1] + 1.5, p[2] + h[1] * 2.5];
    let v = { near: 1e9, from: 0, to: 0, aside: true };
    for (const e of eyes) {
      const [a, b, c] = [q[0] - e.p[0], q[1] - e.p[1], q[2] - e.p[2]];
      const l = Math.hypot(a, b, c);
      const flat = Math.hypot(a, c);
      if (l > 1300) continue;
      if (l < v.near) v.near = l;
      const ahead = l <= 60 || a * e.d[0] + c * e.d[1] >= 0.75 * flat;
      if (!ahead && (!e.round || l > ASIDE)) continue;
      // The wall has to look this way.
      if (-(a * h[0] + c * h[1]) < -0.25 * flat && p[1] < e.p[1] - 5) continue;
      if (q[1] + 3 < cloudTop(q[0], q[2], e.f) - 4) continue;
      let open = true;
      for (let t = 9; t < flat - 7; t += 6) if (land(e.p[0] + (a * t) / flat, e.p[2] + (c * t) / flat, e.half) > e.p[1] + (b * t) / flat + 2.5) {
        open = false;
        break;
      }
      if (!open) continue;
      v.from ||= e.f;
      v.to = e.f;
      if (ahead) v.aside = false;
    }
    looks.set(k, v);
    return v;
  };

  // ---- planting
  const out = [];
  const count = {};
  const taken = new Map();
  const free = (p, r) => {
    const [i, j, k] = p.map((v) => Math.floor(v / 8));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const t of taken.get(`${i + a},${j + b},${k + c}`) ?? []) if (Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2]) < (t[3] + r) * 0.72) return false;
    return true;
  };
  const dice = ([x, y, z]) => {
    const v = Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  const put = (id, p, h, s, r, c, v, tint) => {
    if (!free(p, r)) return false;
    if (gapOf(p) < 14 || blocks([p[0], p[1] - 2, p[2]], r + 1, 4) || crosses(p, r)) return false;
    const k = p.map((q) => Math.floor(q / 8)).join();
    if (!taken.has(k)) taken.set(k, []);
    taken.get(k).push([...p, r]);
    const roll = dice(p);
    const range = [Math.max(c.first, v.from - 14 - Math.floor(roll * 17)), Math.min(c.last, v.to > 1700 ? 65535 : v.to + 14 + Math.floor(roll * 17))];
    if (range[1] <= range[0]) return false;
    // x along the wall, z out of it.
    const m = [h[1], 0, h[0], p[0], 0, 1, 0, p[1], -h[0], 0, h[1], p[2]].map((q, i) => (i % 4 === 3 ? Math.round(q * 16) / 16 : Math.round(q * s * 64) / 64));
    out.push({ mesh: index[id], matrix: m, flags: 0, phase: 0, range, tint: tint.map((q) => clamp(Math.round(q * 32) / 32, 0, 1.99)) });
    count[id] = (count[id] ?? 0) + 1;
    return true;
  };
  const forge = L.stopOf("forge").at;
  const order = [...cells.entries()].sort((a, b) => dice(a[1].p) - dice(b[1].p));
  for (const [k, c] of order) {
    if (c.a < 5) continue;
    const l = Math.hypot(c.n[0], c.n[2]);
    // On level ground anything goes: turned by chance.
    const w = rng.range(0, 6.2832);
    const h = l > 0.2 ? [c.n[0] / l, c.n[2] / l] : [Math.cos(w), Math.sin(w)];
    const p = c.p;
    const N = waves((p[0] + p[1] * 0.25) / 42, (p[2] - p[1] * 0.2) / 42, 901) * 1.5 + 0.35 * waves(p[0] / 13 + p[1] / 60, p[2] / 13, 902);
    const roll = [rng(), rng(), rng(), rng()];
    if (N < -0.55) continue;
    const has = grown.get(k) ?? 0;
    if (has > 9) continue;
    const stop = L.STOPS.find((s) => Math.hypot(p[0] - s.at[0], p[2] - s.at[2]) < s.radius + 3 && Math.abs(p[1] - s.at[1]) < 3.5);
    if (stop || barred("abode", p)) continue;
    // The garden round the pond, the needle's head with its pavilion and the court were planted by hand: only their brims
    // may hang over.
    const kept = (Math.hypot(p[0] - L.TERRACE.center[0], p[2] - L.TERRACE.center[2]) < 62 && p[1] > 60) || (Math.hypot(p[0] - L.NEEDLE.top[0], p[2] - L.NEEDLE.top[2]) < 14 && p[1] > 47) || (p[2] > -48 && p[1] > 32);
    const v = sight(p, h);
    if (!v.from || v.near < NEAREST || v.near > 1000) continue;
    if (p[1] < 14) continue;
    const t = [h[1], -h[0]];
    const at = (d, o) => cells.get(key(p[0] + t[0] * d + h[0] * o, p[1], p[2] + t[1] * d + h[1] * o));
    const side = (d) => at(d, 0) ?? at(d, 4) ?? at(d, -4);
    const [a, b] = [side(6), side(-6)];
    // How far the wall folds inwards here, -1 to 1.
    const fold = a && b ? (-(a.n[0] * t[0] + a.n[2] * t[1]) + (b.n[0] * t[0] + b.n[2] * t[1])) / 2 : -0.2;
    const wet = clamp(0.5 * ramp(0.05, 0.5, fold) + 0.6 * (1 - ramp(0.35, 0.75, c.o)));
    if (v.aside && dice([p[2], p[0], p[1]]) > 0.5) continue;
    const dull = v.aside ? 0.8 : ramp(150, 700, v.near);
    const l0 = rng.range(0.88, 1.16) * (Math.hypot(p[0] - forge[0], p[2] - forge[2]) < 90 ? 0.8 : 1);
    const warm = 0.10 * waves(p[0] / 90, p[2] / 90, 903) + rng.bell(0.03);
    const tint = [l0 * (1.02 + warm), l0, l0 * (0.94 - warm)];
    const big = 0.82 + 0.32 * roll[3] + 0.6 * dull;
    const foot = c.up > 1 ? c.u : p;
    const drop = land(foot[0] + h[0] * 4, foot[2] + h[1] * 4, 1) < foot[1] - 8;
    let done = false;
    // Over a lip.
    if (c.up > 1.2 && drop && l > 0.2 && roll[0] < 0.42 + 0.7 * N + 0.2 * dull) {
      let s = 0;
      while (s < 4 && land(foot[0] + h[0] * (s + 1), foot[2] + h[1] * (s + 1), 1) > foot[1] - 1.6) s += 0.5;
      const e = [foot[0] + h[0] * s, foot[1] + 0.1, foot[2] + h[1] * s];
      const id = roll[1] < 0.4 ? "drape-a" : roll[1] < 0.65 ? "drape-b" : "drape-c";
      const wide = { "drape-a": 3.2, "drape-b": 1.8, "drape-c": 4.4 }[id] * big;
      const backed = [-wide, wide].every((q) => {
        const y = land(e[0] + t[0] * q - h[0] * 2, e[2] + t[1] * q - h[1] * 2, 1);
        return y > e[1] - 2.5;
      });
      if (backed) done = put(id, e, h, big, wide * 0.8, c, v, tint);
    }
    // On a shelf in the wall, or on a head.
    if (!kept && c.up > 2 && has <= 5 && roll[2] < 0.62 + 0.6 * N + 0.2 * dull) {
      // A round handful needs ground all round, or its outer trees stand in the air.
      const round = [0, 1, 2, 3, 4, 5].every((q) => land(foot[0] + Math.cos(q * 1.047) * 2.4 * big, foot[2] + Math.sin(q * 1.047) * 2.4 * big, 1) > foot[1] - 1.8);
      if (c.n[1] > 0.72 && !drop && round) done = put(v.near < TOYS ? "head-c" : roll[1] < 0.6 ? "head-a" : "head-b", [foot[0], foot[1] - 0.15, foot[2]], h, 0.36 * big + 0.05, 2.4 * big, c, v, tint) || done;
      else if (l > 0.15) done = put(v.near < TOYS ? "ledge-c" : at(5, 0)?.up > 1.4 && at(-5, 0)?.up > 1.4 ? "ledge-a" : "ledge-b", [foot[0], foot[1] - 0.1, foot[2]], h, 0.8 * big, 2.6 * big, c, v, tint) || done;
    }
    // Down a joint where water comes.
    if (!done && !(kept && c.p[1] > 66) && c.n[1] < 0.42 && c.n[1] > -0.25 && l > 0.5 && has < 4 && roll[2] < -0.10 + 0.75 * N + 0.72 * wet + 0.22 * dull) {
      put(roll[1] < 0.5 ? "joint-a" : "joint-b", [p[0] - h[0] * 0.15, p[1], p[2] - h[1] * 0.15], h, 0.85 * big, 3.0 * big, c, v, tint);
    }
  }
  // The crown of the slab between the reflection's towers (outcrops.mjs, CROWN): pines and shrubs between its broken rocks.
  for (const [x, z, id, s, turn] of CROWN.green) {
    const y = [0, 1, 2, 3, 4].map((q) => land(x + (q % 2 ? q - 2 : 0) * 2, z + (q % 2 ? 0 : q - 2) * 2, 1)).sort((a, b) => a - b)[1];
    const m = [Math.cos(turn), 0, Math.sin(turn), x, 0, 1, 0, y - 0.2, -Math.sin(turn), 0, Math.cos(turn), z].map((q, i) => (i % 4 === 3 ? q : q * s));
    out.push({ mesh: index[id], matrix: m, flags: 0, phase: 0, range: CROWN.range, tint: [1, 1, 0.94] });
  }
  say(`${out.length} more on the rock`, JSON.stringify(count));
  return out;
}
