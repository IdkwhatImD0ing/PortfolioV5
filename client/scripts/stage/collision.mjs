// The small invisible copy of the scene that the pointer's rays meet (read by src/lib/sect/collision.ts).
//
//   node scripts/stage/collision.mjs [scene folder]      ->  collision.bin, and its entry in meta.json
//
// Run it again whenever a pack or a hotspot changes. Every mesh gives its coarsest level that is still
// true to a few decimetres; crowns of leaves become plain lumps. A triangle belongs to a hotspot when its
// mesh is named in meta.json (hotspots[].meshes, whole names or "gate.*"), else when its middle lies in the
// hotspot's box: the smallest box wins, and the ground a thing stands on stays ground. A thing to click is never
// simplified away (slips and beads vanished once), and near one the rock stays fine: a coarse rock lay in front
// of the abode's door. The falling water has no mesh: a plain sheet along its way stands for it.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MeshoptSimplifier } from "meshoptimizer";
import { INSTANCE, MESH, readPack } from "./pack-lib.mjs";

/** A shape may be off by this much (metres) in a box that can be clicked, and elsewhere. A mesh wider than WIDE_M is terrain. */
const FINE_M = 0.25;
const WIDE_M = 40;
const COARSE_M = 0.8;
/** Nothing further from the flight's path than this can be picked, so nothing further can be in the way. */
const REACH_M = 260;
/** Plants smaller than this do not hide anything, nor do single roof tiles, pins and studs (there are thousands). */
const CROWN_M = 2.5;
const PIN_M = 0.5;
const PIN_BIG_M = 1.1;
/** A hall that is clicked as a whole may be off by this share of its longest side, up to COARSE_M: only small things need FINE_M. */
const SHARE = 0.03;
/** More triangles than this and the rock gets coarser. */
const BUDGET = 60_000;
const LEAF_TRIS = 6;
/** A hotspot smaller than this (its longest side) is a thing: rock stays fine around it. */
const THING_M = 25;
/**
 * What must never be simplified away: the meshes of the forge's relics and the other small items, and the jade
 * slips. (Not the banners, halls and pavilions: they are big enough to hold their shape.)
 */
const SMALL_ITEMS = /^(project|fact|role):/;
const SLIPS = /^slip\d/;
/** Rock this close to a thing's box stays true to ROCK_FINE_M. */
const ROCK_NEAR_M = 4;
const ROCK_FINE_M = 0.5;
/** A mesh with `stands` belongs to a hotspot only this close (in plan) to one of them: one turtle of many under one stele. */
const STAND_M = 2.8;
/** More loose pieces than this get one box for all of them. */
const PIECES = 24;
/** Packs that only stand around: nothing in them is a hotspot because of where it is, only by its name (the old cherry). */
const SCENERY = /^(rock|plants)-/;
const ROCK = /^rock-/;
const PLANTS = /^plants-/;
const MOVING = /^abode\.fly/;
/** Nor are the relics on the forge's qi wheel, and the crumbs of rock about them (src/stage/scene/relics.ts). */
const WHEEL = /^forge-(?!ding|site)/;
const FALL_HOTSPOT = "fact:0";

const inside = (p, c, s, grow = 0) => Math.abs(p[0] - c[0]) <= s[0] / 2 + grow && Math.abs(p[1] - c[1]) <= s[1] / 2 + grow && Math.abs(p[2] - c[2]) <= s[2] / 2 + grow;
const named = (name, patterns) => patterns.some((p) => (p.endsWith("*") ? name.startsWith(p.slice(0, -1)) : name === p));

/** A lump of 8 triangles around the middle of a box, a little smaller than it. */
const LUMP = (() => {
  const [px, nx, py, ny, pz, nz] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((p) => p.map((x) => x * 0.95));
  return [px, nx].flatMap((x) => [py, ny].flatMap((y) => [pz, nz].flatMap((z) => [x, y, z])));
})();

/**
 * Which hotspot a triangle belongs to. `meta` hotspots carry a box and maybe mesh names. The ground: a
 * nearly level triangle in the lowest twentieth of a box taller than 3 m. `byName`: the box alone is not enough.
 * A hotspot with `meshes` takes nothing else (an empty list: nothing at all, it is answered some other way).
 * `also`: meshes that belong to it though they stand outside its box (the box says where it glows), of those near
 * one of `at` when that is given.
 */
export function ownerOf(hotspots) {
  const boxes = [...hotspots].sort((a, b) => a.size[0] * a.size[1] * a.size[2] - b.size[0] * b.size[1] * b.size[2]);
  return (name, mid, up, byName = false) => {
    const stands = (h) => !h.stands || h.stands.some(([x, z]) => Math.hypot(mid[0] - x, mid[2] - z) < STAND_M);
    const own = boxes.find((h) => h.meshes && named(name, h.meshes) && inside(mid, h.center, h.size, 2) && stands(h));
    if (own || byName) return own?.id ?? null;
    for (const h of boxes) {
      if (h.meshes || !inside(mid, h.center, h.size)) continue;
      const low = mid[1] < h.center[1] - h.size[1] / 2 + Math.max(0.35, h.size[1] * 0.05);
      if (h.size[1] > 3 && low && up > 0.9) continue;
      return h.id;
    }
    const far = boxes.find((h) => h.also && named(name, h.also.meshes) && (!h.also.at || h.also.at.some(([x, z]) => Math.hypot(mid[0] - x, mid[2] - z) < h.also.within)));
    return far?.id ?? null;
  };
}

/** Shorter ribbons (metres) are nothing to point at. The way the wind blows (day.ts), and how far it lifts a cloth, degrees. */
const CLOTH_M = 2.5;
const WIND = [0.936, 0, 0.351];
const LIFTS = [4, 32, 58];
/** The sheets a cloth is found at. A flag tied by its side sinks where one tied by its top is lifted. */
function blown(place, wide, long) {
  const o = place(0, 0, 0);
  const minus = (p) => p.map((v, k) => v - o[k]);
  const [half, down] = [minus(place(wide / 2, 0, 0)), minus(place(0, -long, 0))];
  const size = Math.hypot(...down);
  const to = down[1] < -0.7 * size ? WIND : [0, -1, 0];
  const of = o.map((v, k) => v + down[k] * 0.12);
  return LIFTS.flatMap((lift) => {
    const [c, s] = [Math.cos((lift * Math.PI) / 180), Math.sin((lift * Math.PI) / 180) * size];
    const at = (x, y) => o.map((v, k) => v + half[k] * x + (down[k] * c + to[k] * s) * y);
    return [0, 0.5].flatMap((y) => [[at(-1, y), at(1, y), at(1, y + 0.5), of], [at(-1, y), at(1, y + 0.5), at(-1, y + 0.5), of]]);
  });
}

/**
 * World triangles of one pack: calls `add(name, a, b, c)`. `spots` are the boxes the pointer cares about: what
 * lies in one keeps its shape to FINE_M, the rest may be off by `coarse`. `keep(name, mid)`: part of a named
 * hotspot, however small. `thing(name, mid)`: part of something to click, never simplified away. `by`: in rock,
 * `spots` are only places to stay fine around.
 */
function trianglesOf(file, near, spots, coarse, keep, thing, add) {
  const rock = ROCK.test(path.basename(file));
  const p = readPack(file);
  const [verts, tris, clusters, meshes, inst] = ["vertices", "tris", "clusters", "meshes", "instances"].map(p.words);
  const mf = new Float32Array(meshes.buffer);
  const nf = new Float32Array(inst.buffer);
  const shapes = new Map();
  for (let i = 0; i < inst.length; i += 20) {
    if (inst[i + 13] & (INSTANCE.hidden | INSTANCE.shadowOnly)) continue;
    const m = inst[i + 12] * 44;
    const name = p.head.meshes[inst[i + 12]].name;
    // A pine in front of a thing does not keep anyone from clicking it, and there are thousands of them.
    const M = nf.subarray(i, i + 12);
    const place = (x, y, z) => [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]];
    const scale = Math.hypot(M[0], M[4], M[8]);
    const mid = place(mf[m + 4], mf[m + 5], mf[m + 6]);
    if (PLANTS.test(path.basename(file)) && !keep(name, mid)) continue;
    // What moves is not where it was built: the pointer finds the flying cranes by the clock (src/stage/scene/meta.ts).
    if (MOVING.test(name) || (WHEEL.test(path.basename(file)) && nf[i + 19] > 0)) continue;
    const reach = mf[m + 7] * scale;
    if (near(mid) > REACH_M + reach) continue;
    if (meshes[m + 13] & MESH.leaf) {
      const height = mf[m + 16];
      if (!keep(name, mid) && Math.max(height, reach) * scale < CROWN_M) continue;
      const half = [mf[m + 4] - mf[m], height / 2, mf[m + 6] - mf[m + 2]];
      const pts = LUMP.map((v) => place(mf[m + 4] + v[0] * half[0], mf[m + 1] + half[1] + v[1] * half[1], mf[m + 6] + v[2] * half[2]));
      for (let k = 0; k < pts.length; k += 3) add(name, pts[k], pts[k + 1], pts[k + 2]);
      continue;
    }
    if (meshes[m + 13] & MESH.cloth) {
      // Cloth lies flat in its pack and hangs in the wind on the page (scripts/stage/cloth.mjs): the pointer meets it hanging,
      // half lifted and out in a gust. All of that belongs to what the cloth's upper part stands in. What is sewn on it needs none.
      if (mf[m + 18] > 0 && mf[m + 17] * scale > CLOTH_M) for (const [a, b, c, of] of blown(place, mf[m + 16], mf[m + 17])) add(name, a, b, c, of);
      continue;
    }
    const put = ({ P, I }) => {
      const at = (v) => place(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
      for (let t = 0; t < I.length; t += 3) add(name, at(I[t]), at(I[t + 1]), at(I[t + 2]));
    };
    const touching = spots.filter((s) => inside(mid, s.center, s.size, reach + (rock ? ROCK_NEAR_M : 0)));
    if ((rock || reach >= WIDE_M) && touching.length) {
      // Terrain with something to click standing in it: that part fine, the rest not.
      const close = (p) => touching.some((s) => inside(p, s.center, s.size, rock ? ROCK_NEAR_M : 0.5));
      put(plain(m, (rock ? ROCK_FINE_M : FINE_M) / scale, (p) => close(place(...p))));
      put(plain(m, coarse / scale, (p) => !close(place(...p))));
      continue;
    }
    const sharp = Math.min(coarse, ...touching.map((s) => Math.max(FINE_M, Math.max(...s.size) * SHARE)));
    if (reach < (sharp > FINE_M * 1.5 ? PIN_BIG_M : PIN_M)) continue;
    const wanted = sharp;
    const whole = thing(name, mid);
    const key = `${m}:${(wanted / scale).toFixed(2)}:${whole}`;
    let shape = shapes.get(key);
    if (!shape) shapes.set(key, (shape = plain(m, wanted / scale, undefined, whole)));
    put(shape);
  }

  /**
   * The mesh at record `m` in its own space, off by at most `allowed`: its coarsest level that is, then plainer
   * still. `keep`: only triangles whose middle passes. `whole`: none of it may get lost.
   */
  function plain(m, allowed, keep, whole) {
    let lod = 0;
    while (lod + 1 < meshes[m + 12] && mf[m + 22 + (lod + 1) * 4] <= allowed) lod++;
    const P = [];
    const I = [];
    const seen = new Map();
    const first = meshes[m + 20 + lod * 4];
    for (let c = first; c < first + meshes[m + 21 + lod * 4]; c++) {
      const [fv, ft, n] = [clusters[c * 8 + 5], clusters[c * 8 + 6], (clusters[c * 8 + 7] >> 8) & 255];
      // One vertex per place: normals and texture seams mean nothing here.
      const at = (k) => {
        const [a, b] = [verts[(fv + k) * 6], verts[(fv + k) * 6 + 1] & 65535];
        const id = a * 65536 + b;
        let v = seen.get(id);
        if (v === undefined) {
          seen.set(id, (v = P.length / 3));
          P.push(mf[m] + mf[m + 3] * (a & 65535), mf[m + 1] + mf[m + 3] * (a >>> 16), mf[m + 2] + mf[m + 3] * b);
        }
        return v;
      };
      for (let t = ft; t < ft + n; t++) I.push(at(tris[t] & 255), at((tris[t] >> 8) & 255), at((tris[t] >> 16) & 255));
    }
    const pos = Float32Array.from(P);
    const chosen = [];
    for (let t = 0; t < I.length; t += 3) {
      const tri = I.slice(t, t + 3);
      if (!keep || keep([0, 1, 2].map((k) => (P[tri[0] * 3 + k] + P[tri[1] * 3 + k] + P[tri[2] * 3 + k]) / 3))) chosen.push(...tri);
    }
    const idx = Uint32Array.from(chosen);
    if (idx.length <= 36) return { P: pos, I: idx };
    let [out] = MeshoptSimplifier.simplify(idx, pos, 3, 0, allowed, ["ErrorAbsolute", "Prune", "Permissive"]);
    // Many loose pieces do not fold together: then the blunt way, which fuses them.
    if (allowed > FINE_M && out.length > 300) {
      const [blunt] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, 0, allowed / MeshoptSimplifier.getScale(pos, 3));
      if (blunt.length && blunt.length < out.length) out = blunt;
    }
    // Thin pieces (a slip, a bead) fold to nothing: then each gets its box.
    if (whole && area(pos, out) < 0.6 * area(pos, idx)) return boxes(pos, idx);
    return { P: pos, I: out };
  }
}

function area(P, I) {
  let sum = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const [ux, uy, uz, vx, vy, vz] = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2], P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  return sum / 2;
}

const FACES = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];

/** A box for each loose piece of a mesh, or one for all when there are many. */
function boxes(pos, idx) {
  const up = new Map();
  const root = (v) => {
    while (up.has(v)) v = up.get(v);
    return v;
  };
  for (let t = 0; t < idx.length; t += 3)
    for (const v of [idx[t + 1], idx[t + 2]]) {
      const [a, b] = [root(idx[t]), root(v)];
      if (a !== b) up.set(b, a);
    }
  let pieces = new Map();
  for (const v of idx) {
    const r = root(v);
    if (!pieces.has(r)) pieces.set(r, []);
    pieces.get(r).push(v);
  }
  if (pieces.size > PIECES) pieces = new Map([[0, [...idx]]]);
  const P = [];
  const I = [];
  for (const list of pieces.values()) {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const v of list)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], pos[v * 3 + k]);
        hi[k] = Math.max(hi[k], pos[v * 3 + k]);
      }
    const first = P.length / 3;
    for (let c = 0; c < 8; c++) P.push(c & 4 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], c & 1 ? hi[2] : lo[2]);
    I.push(...FACES.map((f) => first + f));
  }
  return { P: Float32Array.from(P), I: Uint32Array.from(I) };
}

/** The sheet of falling water from the lip to the pool (layout.ts FALL), as free water falls: far out first, then steeply. */
export function fallSheet({ lip, pool, width }) {
  const [dx, dz] = [pool[0] - lip[0], pool[2] - lip[2]];
  const l = Math.hypot(dx, dz) || 1;
  const side = [(-dz / l) * (width / 2), (dx / l) * (width / 2)];
  const at = (k, s) => {
    const fallen = (k / 8) ** 2;
    const out = k / 8;
    return [lip[0] + dx * out + side[0] * s, lip[1] + (pool[1] - lip[1]) * fallen, lip[2] + dz * out + side[1] * s];
  };
  return Array.from({ length: 8 }, (_, k) => [[at(k, -1), at(k, 1), at(k + 1, 1)], [at(k, -1), at(k + 1, 1), at(k + 1, -1)]]).flat();
}

const BALL_HOTSPOT = "formation";
/** A plain ball of 120 triangles. */
export function ball(center, r, round = 12, rows = 6) {
  const at = (i, k) => {
    const [a, b] = [(i / round) * 2 * Math.PI, (k / rows) * Math.PI];
    return [center[0] + r * Math.sin(b) * Math.cos(a), center[1] + r * Math.cos(b), center[2] + r * Math.sin(b) * Math.sin(a)];
  };
  const out = [];
  for (let i = 0; i < round; i++) for (let k = 0; k < rows; k++) {
    if (k > 0) out.push([at(i, k), at(i + 1, k), at(i, k + 1)]);
    if (k < rows - 1) out.push([at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)]);
  }
  return out;
}

/** The file from a list of triangles: `soup` holds 9 numbers each, `owner` a hotspot id or null each. */
export function writeCollision(soup, owner) {
  const count = owner.length;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < soup.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], soup[i]);
    hi[i % 3] = Math.max(hi[i % 3], soup[i]);
  }
  const step = lo.map((v, k) => Math.max(hi[k] - v, 1e-6) / 65535);
  // Vertices on the file's grid, each kept once.
  const seen = new Map();
  const points = [];
  const corners = new Uint32Array(count * 3);
  for (let c = 0; c < count * 3; c++) {
    const q = [0, 1, 2].map((k) => Math.round((soup[c * 3 + k] - lo[k]) / step[k]));
    const key = q[0] * 4294967296 + q[1] * 65536 + q[2];
    let v = seen.get(key);
    if (v === undefined) {
      v = points.length / 3;
      seen.set(key, v);
      points.push(...q);
    }
    corners[c] = v;
  }
  // The tree works on what the page will read back, so its boxes hold the rounded triangles.
  const at = (c, k) => Math.fround(Math.fround(lo[k]) + points[corners[c] * 3 + k] * Math.fround(step[k]));
  const box = new Float32Array(count * 6);
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [at(t * 3, k), at(t * 3 + 1, k), at(t * 3 + 2, k)];
      box[t * 6 + k] = Math.min(a, b, c) - 0.002;
      box[t * 6 + 3 + k] = Math.max(a, b, c) + 0.002;
    }
  }
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  const nodes = [];
  const area = (b) => {
    const [x, y, z] = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
    return x < 0 ? 0 : x * y + y * z + z * x;
  };
  const empty = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const grow = (b, t) => {
    for (let k = 0; k < 3; k++) {
      b[k] = Math.min(b[k], box[t * 6 + k]);
      b[k + 3] = Math.max(b[k + 3], box[t * 6 + 3 + k]);
    }
  };
  const merge = (a, b) => a.map((v, k) => (k < 3 ? Math.min(v, b[k]) : Math.max(v, b[k])));
  const BINS = 16;
  const build = (from, to) => {
    const index = nodes.length;
    const b = empty();
    const mid = empty();
    for (let i = from; i < to; i++) {
      const t = order[i];
      grow(b, t);
      for (let k = 0; k < 3; k++) {
        const c = (box[t * 6 + k] + box[t * 6 + 3 + k]) / 2;
        mid[k] = Math.min(mid[k], c);
        mid[k + 3] = Math.max(mid[k + 3], c);
      }
    }
    const node = { b, link: from, count: to - from };
    nodes.push(node);
    if (to - from <= LEAF_TRIS) return index;
    // The cheapest of 16 cuts on each axis, by the area of the two halves.
    let best = { cost: Infinity };
    for (let k = 0; k < 3; k++) {
      const w = mid[k + 3] - mid[k];
      if (w <= 1e-6) continue;
      const bins = Array.from({ length: BINS }, () => ({ n: 0, b: empty() }));
      const binOf = (t) => Math.min(BINS - 1, Math.floor((((box[t * 6 + k] + box[t * 6 + 3 + k]) / 2 - mid[k]) / w) * BINS));
      for (let i = from; i < to; i++) {
        const bin = bins[binOf(order[i])];
        bin.n++;
        grow(bin.b, order[i]);
      }
      const right = [];
      let acc = { n: 0, b: empty() };
      for (let i = BINS - 1; i > 0; i--) {
        acc = { n: acc.n + bins[i].n, b: merge(acc.b, bins[i].b) };
        right[i] = acc;
      }
      acc = { n: 0, b: empty() };
      for (let i = 1; i < BINS; i++) {
        acc = { n: acc.n + bins[i - 1].n, b: merge(acc.b, bins[i - 1].b) };
        if (!acc.n || !right[i].n) continue;
        const cost = acc.n * area(acc.b) + right[i].n * area(right[i].b);
        if (cost < best.cost) best = { cost, side: (t) => binOf(t) < i };
      }
    }
    const part = Array.from(order.subarray(from, to));
    let left = best.side ? part.filter(best.side) : part.slice(0, part.length >> 1);
    const right = best.side ? part.filter((t) => !best.side(t)) : part.slice(part.length >> 1);
    if (!left.length || !right.length) left = part.splice(0, part.length >> 1);
    order.set([...left, ...(right.length && left.length + right.length === to - from ? right : part)], from);
    build(from, from + left.length);
    node.link = build(from + left.length, to);
    node.count = 0;
    return index;
  };
  if (count) build(0, count);

  const ids = [...new Set(owner.filter(Boolean))].sort();
  const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
  const names = Buffer.from(JSON.stringify(ids));
  const head = Buffer.alloc(64);
  head.write("SCOL", 0, "latin1");
  [1, nodes.length, count, points.length / 3, names.length].forEach((v, i) => head.writeUInt32LE(v, 4 + i * 4));
  [...lo, ...step].forEach((v, i) => head.writeFloatLE(v, 24 + i * 4));
  const tree = Buffer.alloc(nodes.length * 32);
  nodes.forEach((n, i) => {
    n.b.forEach((v, k) => tree.writeFloatLE(v, i * 32 + (k < 3 ? k * 4 : 16 + (k - 3) * 4)));
    tree.writeUInt32LE(n.link, i * 32 + 12);
    tree.writeUInt32LE(n.count, i * 32 + 28);
  });
  const sorted = new Uint32Array(count * 3);
  const own = Buffer.alloc(count);
  order.forEach((t, i) => {
    sorted.set(corners.subarray(t * 3, t * 3 + 3), i * 3);
    own[i] = owner[t] ? ids.indexOf(owner[t]) + 1 : 0;
  });
  return Buffer.concat([head, pad(names), tree, pad(Buffer.from(Uint16Array.from(points).buffer)), Buffer.from(sorted.buffer), pad(own)]);
}

async function main(dir) {
  const metaFile = path.join(dir, "meta.json");
  const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
  const frames = JSON.parse(fs.readFileSync(path.join(dir, "camera.json"), "utf8")).frames.filter((_, i) => i % 6 === 0).map((f) => f.p);
  const near = (p) => Math.sqrt(frames.reduce((d, q) => Math.min(d, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2), Infinity));
  const spots = [...meta.hotspots, ...(meta.lore ?? []).flatMap((l) => l.boxes ?? [l])];
  const owner = ownerOf(meta.hotspots);
  const keep = (name, mid) => meta.hotspots.some((h) => h.meshes && named(name, h.meshes) && inside(mid, h.center, h.size, 2));
  const small = (h) => Math.max(...h.size) < THING_M && Math.max(...h.size) > 0;
  const things = meta.hotspots.filter(small);
  const thing = (name, mid) => {
    const id = owner(name, mid, 0);
    return id !== null && (SMALL_ITEMS.test(id) || (id === "resume" && SLIPS.test(name)));
  };
  const { FALL } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
  const packs = fs.readdirSync(dir).filter((f) => f.endsWith(".spk")).sort();
  let soup;
  let own;
  let share;
  let was = Infinity;
  for (let coarse = COARSE_M; ; coarse *= 1.5) {
    soup = [];
    own = [];
    share = {};
    for (const f of packs) {
      const before = own.length;
      trianglesOf(path.join(dir, f), near, ROCK.test(f) ? things : spots, ROCK.test(f) ? coarse : COARSE_M, keep, thing, (name, a, b, c, of) => {
        const u = b.map((v, k) => v - a[k]);
        const v = c.map((x, k) => x - a[k]);
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(...n);
        const mid = a.map((x, k) => (x + b[k] + c[k]) / 3);
        if (l < 1e-6 || near(mid) > REACH_M) return;
        soup.push(...a, ...b, ...c);
        own.push(owner(name, of ?? mid, Math.abs(n[1]) / l, SCENERY.test(f)));
      });
      share[f.replace(/\.spk$/, "")] = own.length - before;
    }
    for (const [a, b, c] of fallSheet(FALL)) {
      soup.push(...a, ...b, ...c);
      own.push(meta.hotspots.some((h) => h.id === FALL_HOTSPOT) ? FALL_HOTSPOT : null);
    }
    // The armillary sphere is all thin rings: a pointer at its middle would find the floor behind it.
    const sphere = meta.hotspots.find((h) => h.id === BALL_HOTSPOT);
    if (sphere) for (const [a, b, c] of ball(sphere.center, Math.min(...sphere.size) / 2)) {
      soup.push(...a, ...b, ...c);
      own.push(BALL_HOTSPOT);
    }
    // Plainer scenery no longer helps when what is left is mostly things to click.
    if (own.length <= BUDGET || own.length > was * 0.9) break;
    was = own.length;
  }
  const bytes = writeCollision(soup, own);
  fs.writeFileSync(path.join(dir, "collision.bin"), bytes);
  meta.collision = { file: "collision.bin", bytes: bytes.length, rev: crypto.createHash("sha1").update(bytes).digest("hex").slice(0, 10) };
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1) + "\n");
  const has = new Set(own);
  const bare = meta.hotspots.filter((h) => !has.has(h.id) && near(h.center) < REACH_M);
  console.log(`${dir}/collision.bin: ${own.length} triangles from ${packs.length} packs, ${(bytes.length / 1024).toFixed(0)} KB`);
  console.log(Object.entries(share).map(([k, v]) => `${k} ${v}`).join(", "));
  console.log(`hotspots with a shape: ${[...has].filter(Boolean).sort().join(", ") || "none"}`);
  if (bare.length) console.log(`${bare.length} with none yet (the page uses their boxes): ${bare.slice(0, 14).map((h) => h.id).join(", ")}${bare.length > 14 ? ", ..." : ""}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv[2] ?? "public/sect/stage");
