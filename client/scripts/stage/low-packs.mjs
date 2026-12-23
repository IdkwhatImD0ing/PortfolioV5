// Makes the light copies of a scene's packs for phones: <scene>/low/<pack>.spk, and names them in scene.json.
//
//   node scripts/stage/low-packs.mjs [scene folder] [--out folder] [--rock 18] [--isle 2.5] [--thin 1] [--rows 735]
//
// The flight's path is fixed, so it is known how near every single thing ever comes. A level of detail that Low would
// never pick from there is left out, and so is a thing that never gets three pixels wide. The finest level that is left
// is then thinned as far as those pixels allow, small loose bits first. Runs last, after the light bake and build-scene.mjs (that one writes scene.json
// anew without these copies: the page then simply takes the full packs).
import "./box.mjs";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { MeshoptClusterizer, MeshoptSimplifier } from "meshoptimizer";
import { readPack, revOf, savePack } from "./pack-lib.mjs";

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const load = (f) => import(pathToFileURL(path.resolve(f)).href);
const { showsFrom } = await load("src/stage/scene/layout.ts");
const { LOW } = await load("src/stage/quality.ts");

await Promise.all([MeshoptClusterizer.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true;

const from = process.argv[2]?.startsWith("--") || !process.argv[2] ? "public/sect/stage" : process.argv[2];
const to = arg("out", from);
/**
 * Pixels a kind of thing may be off: when the finest level is chosen, while Low draws (the errors in the pack are
 * written so that LOW.lodPixels comes to this), and how far thinning may move a point. Rock says a larger error than one
 * sees: it counts the turn of its faces too, and has no lines to break. Letters break first of all, and the coarse
 * levels of leaves are a few large cards that close a crown to a black pad. Cast figures (the dragons round the
 * Heart-Mirror) live by their horns and spikes.
 */
const POINT = Number(arg("thin", "1"));
const KINDS = {
  rock: { finest: Number(arg("rock", "18")), drawn: 8, thin: POINT },
  // A floating island is seen all round against the sky: there every facet shows, and at eighteen pixels it is folded paper.
  // It is seen from much the same way off all the time, so one coarser level beside the finest will do.
  // Up to `cheap` triangles it is as fine as this says; what would need more, the few one flies close by, may be off by `near`.
  isle: { finest: Number(arg("isle", "1.5")), drawn: 1.5, thin: 2 * POINT, cheap: 5600, near: 12 },
  leaf: { finest: 1.5, drawn: 1.5, thin: 0 },
  // The woods of the green country: whole trees with a crown's picture on them, no cards to break. The level with a body
  // and a trunk a tree does from near by; but it has to last, for the plain ones after it are cones where High has crowns.
  wood: { finest: 4, drawn: 0.9, thin: 0 },
  letters: { finest: 1.2, drawn: 1.2, thin: 0.35 },
  figures: { finest: 1.6, drawn: 2.4, thin: 0.4 },
  // A floor or a roof of many single stones: moved by four pixels each, they gape like loose shingles.
  laid: { finest: 1.5, drawn: 1.5, thin: POINT },
  other: { finest: LOW.lodPixels, drawn: LOW.lodPixels, thin: POINT },
  // Laid flat in its pack (scripts/stage/cloth.mjs): thinned there, nothing would be left to fold. The ball round it holds
  // wherever it may blow, so the flight seems nearer to it than it comes: the level is chosen as if twice as far off.
  // Drawn finer than other things all the same, or it cuts through what is sewn on it.
  cloth: { finest: LOW.lodPixels * 2, drawn: 1.5, thin: 0 },
};
/**
 * Roofs are laid from single tiles, and a tile is smaller than the smallest thing Low draws: from afar a green roof
 * would lose them all at once and show its boards. So they claim to be larger than they are, and stay down to this many
 * pixels. Farther off the roof is one surface, and the upper side of its boards has the colour of the tiles.
 */
const SKIN = /^(tile\.)?(tile\d|pan(?!el)|drip|run|eave|cap|ridge\.tile)/;
const SKIN_PX = 2.4;
/** What is wider than this (metres to its rim) is a whole roof already. */
const TILE = 1.2;
const BOARDS = /\.boards$/;
/** The floating islands' own stone (scripts/stage/isles/bodies.mjs), among the plants and houses of their packs. */
const ISLE = /^isle-(dawn|brush|court|keep|boat|crescent|eye|peach|bowl|block|crumb|shard|leaf|chip|slab|icefire-under|icefire-ice)$/;
/**
 * Where one body may be off by more or less than other large islands: <pack> <mesh> pixels. The island beside the library
 * flight (pass-b) is looked at from close by, and at twelve pixels flat green facets stood among its pines. It costs 0.25 MB
 * of vertices, and there is hardly any to spare: see the sum this script prints.
 */
const NEAR = { "isle-blue isle-peach": 4.5 };
/** The houses on them: each level was drawn by hand (isles/houses.mjs), so a coarser one has fewer tiles and no holes. */
const DRAWN = /^isle-(pagoda|hall|house|pavilion)$/;
/** The packs of scripts/stage/green.mjs that hold trees. */
const WOODS = /^plants-(green|cling)$/;
/** Packs with something in them that joins a mover or shivers by its name when it comes up (src/stage/scene/joins.ts): these keep their names. */
const NAMED = /^(mission-site|arena-sword|gate-(monuments|paifang|court))$/;
/** A level that has lost more than this part of what one sees from one side has holes in it. */
const HOLES = 0.1;
/** Materials that letters are made of. */
const { MATERIALS } = await load("src/stage/scene/materials.ts");
const of = (names) => new Set(MATERIALS.flatMap((m, i) => (names.test(m.name) ? [i] : [])));
const LETTERS = of(/^(glyph_|gilt$|gold_leaf$|carved_red$|cloth_gold$)/);
const FIGURES = of(/^(mirror_bronze|bronze|verdigris)$/);
// Rows of the picture Low draws at most: a tablet's 4 : 3 at 1.6 million pixels and LOW.renderScale.
const ROWS = Number(arg("rows", "735"));
const camera = JSON.parse(fs.readFileSync("public/sect/stage/camera.json", "utf8")).frames;
/** The path every four frames, with how many pixels a metre is at one metre's distance there. */
const path4 = camera.filter((c, i) => c.f % 4 === 0 || i === camera.length - 1).map((c) => ({ f: c.f, p: c.p, d: [-2 * (c.q[0] * c.q[2] + c.q[3] * c.q[1]), -2 * (c.q[1] * c.q[2] - c.q[3] * c.q[0]), 2 * (c.q[0] ** 2 + c.q[1] ** 2) - 1], scale: ROWS / (2 * Math.tan((c.fovY * Math.PI) / 360)) }));

/**
 * Pixels a metre of this thing gets when the flight is nearest to it, in the frames it shows. `balls` are its clusters
 * [x, y, z, radius]: a long thing is asked piece by piece when the flight comes into the ball around all of it.
 * `ahead`: only where the flight looks its way. A floating island comes nearest when it is already beside or behind it.
 */
function nearest(center, radius, a, b, balls, ahead) {
  let best = 0;
  for (const c of path4) {
    if (c.f < a - 4 || c.f > b + 4) continue;
    // The visitor stands three metres beside the path at the gate (lib/sect/framing.ts), and pictures fall between two frames.
    const beside = c.f > 44 && c.f < 142 ? 4 : 1;
    const far = Math.hypot(c.p[0] - center[0], c.p[1] - center[1], c.p[2] - center[2]);
    if (c.scale / Math.max(far - radius - beside, 0.5) <= best) continue;
    let d = far - radius;
    if (ahead || d < radius) {
      d = Infinity;
      for (const k of balls()) {
        const away = Math.hypot(c.p[0] - k[0], c.p[1] - k[1], c.p[2] - k[2]);
        // Forty degrees to each side: the picture, and what a stop's framing turns it.
        if (ahead && c.d.reduce((s, v, i) => s + v * (k[i] - c.p[i]), 0) + k[3] < 0.76 * away) continue;
        // The balls of their clusters are wide and mostly air.
        d = Math.min(d, away - k[3] * (ahead ? 0.5 : 1));
      }
      if (d === Infinity) continue;
    }
    best = Math.max(best, c.scale / Math.max(d - beside, 0.5));
  }
  return best;
}

const join = (list) => {
  const all = new Uint32Array(list.reduce((s, a) => s + a.length, 0));
  let at = 0;
  for (const a of list) {
    all.set(a, at);
    at += a.length;
  }
  return all;
};

/** Numbers the different rows of `words` (six a vertex, and two of light) in the order they come. */
function weld(words, light, n) {
  const size = 1 << Math.ceil(Math.log2(n * 2 + 1));
  const table = new Int32Array(size).fill(-1);
  const into = new Uint32Array(n);
  const first = [];
  for (let i = 0; i < n; i++) {
    let h = 0;
    for (let k = 0; k < 6; k++) h = Math.imul(h ^ words[i * 6 + k], 0x9e3779b1) ^ (h >>> 13);
    for (h = (h ^ (h >>> 15)) & (size - 1); ; h = (h + 1) & (size - 1)) {
      const j = table[h];
      if (j < 0) {
        table[h] = first.length;
        into[i] = first.length;
        first.push(i);
        break;
      }
      const o = first[j];
      let same = !light || (light[o * 2] === light[i * 2] && light[o * 2 + 1] === light[i * 2 + 1]);
      for (let k = 0; same && k < 6; k++) same = words[o * 6 + k] === words[i * 6 + k];
      if (same) {
        into[i] = j;
        break;
      }
    }
  }
  return { into, first };
}

/** Area of a run of clusters as seen from each of the six sides. */
function sides(C, V, T, step, c0, cn) {
  const out = new Float64Array(6);
  for (let c = c0; c < c0 + cn; c++) {
    const [v0, t0, nt] = [C[c * 8 + 5], C[c * 8 + 6], (C[c * 8 + 7] >>> 8) & 255];
    for (let t = t0; t < t0 + nt; t++) addSides(out, step, [T[t] & 255, (T[t] >>> 8) & 255, (T[t] >>> 16) & 255].map((v) => (v0 + v) * 6).map((o) => [V[o] & 0xffff, V[o] >>> 16, V[o + 1] & 0xffff]));
  }
  return out;
}
function addSides(out, step, [p, q, r]) {
  const [a, b] = [q, r].map((v) => v.map((x, k) => (x - p[k]) * step));
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].forEach((x, k) => (out[k * 2 + (x < 0 ? 1 : 0)] += Math.abs(x) / 2));
}
/**
 * Metres of hole in a level, going by the area it has lost against the finest. The simplifier says how far a point has
 * moved, and to it a paving stone that shrinks to nothing has moved by its thickness: floors and roofs of many single
 * pieces broke into loose shingles long before their error said so. Narrow sides (the joints between stones) do not count.
 */
function hole(whole, level) {
  const all = whole.reduce((a, b) => a + b, 0);
  let lost = 0;
  whole.forEach((w, k) => {
    if (w > all * 0.12 && level[k] < w * (1 - HOLES)) lost = Math.max(lost, w - level[k]);
  });
  return 0.5 * Math.sqrt(lost);
}

/** Single pieces a run of clusters is made of. */
function pieces(C, V, T, c0, cn) {
  const at = new Map();
  const up = [];
  const root = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let c = c0; c < c0 + cn; c++) {
    const [v0, t0, nt] = [C[c * 8 + 5], C[c * 8 + 6], (C[c * 8 + 7] >>> 8) & 255];
    for (let t = t0; t < t0 + nt; t++) {
      const [a, b, d] = [T[t] & 255, (T[t] >>> 8) & 255, (T[t] >>> 16) & 255].map((v) => {
        const key = V[(v0 + v) * 6] * 65536 + (V[(v0 + v) * 6 + 1] & 0xffff);
        if (!at.has(key)) at.set(key, up.push(up.length) - 1);
        return at.get(key);
      });
      up[root(b)] = root(a);
      up[root(d)] = root(a);
    }
  }
  return up.filter((v, i) => v === i).length;
}

/** Fewer triangles for one level, no point of it off by more than `error` metres. Null when there is little to gain. */
function thin(level, mesh, error, whole) {
  const { words, light, tris } = level;
  const { into, first } = weld(words, light, words.length / 6);
  const n = first.length;
  const P = new Float32Array(n * 3);
  const A = new Float32Array(n * 4);
  first.forEach((o, i) => {
    const [a, b, c] = [words[o * 6], words[o * 6 + 1], words[o * 6 + 2]];
    P.set([a & 0xffff, a >>> 16, b & 0xffff].map((v, k) => mesh[k] + mesh[3] * v), i * 3);
    const [x, y] = [((c & 0xfff) / 4095) * 2 - 1, (((c >>> 12) & 0xfff) / 4095) * 2 - 1];
    const z = 1 - Math.abs(x) - Math.abs(y);
    const t = Math.max(-z, 0);
    const v = [x + (x >= 0 ? -t : t), y + (y >= 0 ? -t : t), z];
    const l = Math.hypot(...v) || 1;
    A.set([v[0] / l, v[1] / l, v[2] / l, (words[o * 6 + 4] & 255) / 255], i * 4);
  });
  const index = tris.map((v) => into[v]);
  const scale = MeshoptSimplifier.getScale(P, 3);
  const [idx, off] = MeshoptSimplifier.simplifyWithAttributes(index, P, 3, A, 4, [0.12, 0.12, 0.12, 0.05], null, 3 * 12, error / scale, ["Prune"]);
  if (idx.length > tris.length * 0.8 || idx.length < 36) return null;
  const left = new Float64Array(6);
  for (let i = 0; i < idx.length; i += 3) addSides(left, 1, [0, 1, 2].map((k) => Array.from(P.subarray(idx[i + k] * 3, idx[i + k] * 3 + 3))));
  if (whole && hole(whole, left) > error) return null;
  const b = MeshoptClusterizer.buildMeshlets(idx, P, 3, 64, 96, 0.35);
  const bounds = MeshoptClusterizer.computeMeshletBounds(b, P, 3);
  return { b, bounds, first, words, light, error: off * scale };
}

const scene = JSON.parse(fs.readFileSync(path.join(from, "scene.json"), "utf8"));
fs.mkdirSync(path.join(to, "low"), { recursive: true });
let before = 0;
let after = 0;
const total = { vertices: 0, tris: 0, clusters: 0, lights: 0, meshes: 0, instances: 0 };
const kept = new Set();
for (const entry of scene.packs) {
  if (entry.light) continue;
  const pack = readPack(path.join(from, entry.file));
  const [V, T, C, L, M, I] = ["vertices", "tris", "clusters", "light", "meshes", "instances"].map((k) => pack.words(k));
  const [Mf, If, Cf] = [M, I, C].map((x) => new Float32Array(x.buffer, x.byteOffset, x.length));
  const count = M.length / 44;
  const px = new Float64Array(count);
  /** Radius each mesh claims to have. */
  const claim = Array.from({ length: count }, (_, k) => Mf[k * 44 + 7] * (Mf[k * 44 + 7] < TILE && SKIN.test(pack.head.meshes[k]?.name ?? "") ? LOW.minPixels / SKIN_PX : 1));
  const live = [];
  const start = Math.max(showsFrom(entry.id), entry.range[0]);
  for (let i = 0; i < I.length; i += 20) {
    if (I[i + 13] & 2) continue; // hidden for good
    const m = I[i + 12] * 44;
    const at = [0, 4, 8].map((r) => If[i + r] * Mf[m + 4] + If[i + r + 1] * Mf[m + 5] + If[i + r + 2] * Mf[m + 6] + If[i + r + 3]);
    const scale = If[i + 17];
    const isle = ISLE.test(pack.head.meshes[I[i + 12]]?.name ?? "");
    // What moves may be so much nearer at times. Islands only rise and sink a little.
    const roams = If[i + 19] > 0 ? (isle ? 2 : 12) : 0;
    const radius = Mf[m + 7] * scale + roams;
    let pieces = null;
    const balls = () =>
      (pieces ??= Array.from({ length: M[m + 21] }, (_, c) => {
        const o = (M[m + 20] + c) * 8;
        const ball = [0, 4, 8].map((r) => If[i + r] * Cf[o] + If[i + r + 1] * Cf[o + 1] + If[i + r + 2] * Cf[o + 2] + If[i + r + 3]);
        return [...ball, Cf[o + 3] * scale + roams];
      }));
    const p = nearest(at, radius, Math.max(start, I[i + 15] & 0xffff), I[i + 15] >>> 16, balls, isle) * scale;
    // A little under the size Low leaves out by itself: a wider window may see it a little larger.
    if (claim[I[i + 12]] * 2 * p < LOW.minPixels * 0.7) continue;
    live.push(i);
    px[I[i + 12]] = Math.max(px[I[i + 12]], p);
  }
  // What the roofs of this pack are laid with.
  const laid = new Map();
  for (let k = 0; k < count; k++) if (SKIN.test(pack.head.meshes[k]?.name ?? "")) {
    const id = V[M[k * 44 + 14] * 6 + 2] >>> 24;
    laid.set(id, (laid.get(id) ?? 0) + 1);
  }
  const tile = [...laid].sort((a, b) => b[1] - a[1])[0]?.[0];
  const place = new Int32Array(count).fill(-1);
  const out = { vertices: [], tris: [], clusters: [], light: [], meshes: [] };
  const n = { vertices: 0, tris: 0, clusters: 0, lights: 0, meshes: 0, instances: 0 };
  for (let k = 0; k < count; k++) {
    if (!px[k]) continue;
    const m = M.slice(k * 44, k * 44 + 44);
    const mf = new Float32Array(m.buffer);
    const lods = m[12];
    let gilded = 0;
    let cast = 0;
    const last = k + 1 < count ? M[k * 44 + 58] : V.length / 6;
    for (let v = m[14]; v < last; v++) {
      if (LETTERS.has(V[v * 6 + 2] >>> 24)) gilded++;
      else if (FIGURES.has(V[v * 6 + 2] >>> 24)) cast++;
    }
    const most = (last - m[14]) * 0.2;
    if (tile !== undefined && BOARDS.test(pack.head.meshes[k]?.name ?? ""))
      for (let v = m[14]; v < last; v++) {
        const w = V[v * 6 + 2];
        // The second part of the normal is its way up.
        if ((((w >>> 12) & 0xfff) / 4095) * 2 - 1 > 0.2) V[v * 6 + 2] = ((w & 0xffffff) | (tile << 24)) >>> 0;
      }
    const many = (l) => Array.from({ length: m[21 + l * 4] }, (_, c) => (C[(m[20 + l * 4] + c) * 8 + 7] >>> 8) & 255).reduce((a, b) => a + b, 0);
    const area = (l) => sides(C, V, T, mf[3], m[20 + l * 4], m[21 + l * 4]);
    // Rock is one skin without pieces, and a thinner plant is not a broken one, whatever pack it stands in: with holes
    // reckoned in, a far pine would be drawn from its finest needles, and those dissolve into a grey ghost.
    const isle = ISLE.test(pack.head.meshes[k]?.name ?? "");
    const drawn = DRAWN.test(pack.head.meshes[k]?.name ?? "");
    const stone = isle || /^rock-/.test(entry.id);
    const whole = stone || drawn || m[13] & 1 || /^plants-|-crag$/.test(entry.id) ? null : area(0);
    const flat = whole && whole[2] > whole.reduce((a, b) => a + b, 0) * 0.25 && mf[7] > 2.5;
    const kind = KINDS[m[13] & 16 ? "cloth" : m[13] & 1 ? (WOODS.test(entry.id) ? "wood" : "leaf") : isle ? "isle" : stone ? "rock" : gilded > most ? "letters" : cast > most ? "figures" : flat && pieces(C, V, T, m[20], m[21]) >= 40 ? "laid" : "other"];
    mf[7] = claim[k];
    if (whole) for (let l = 1; l < lods; l++) mf[22 + l * 4] = Math.max(mf[22 + l * 4], mf[22 + (l - 1) * 4], hole(whole, area(l)));
    const near = NEAR[`${entry.id} ${pack.head.meshes[k]?.name}`] ?? kind.near;
    let first = 0;
    for (let l = 1; l < lods; l++) if (mf[22 + l * 4] * px[k] <= kind.finest) first = l;
    if (near) while (first + 1 < lods && many(first) > kind.cheap && mf[22 + first * 4 + 4] * px[k] <= near) first++;
    const vertexAt = n.vertices;
    const lightAt = n.lights;
    const lit = (m[13] & 2) !== 0;
    /** Levels of this mesh, finest first: runs of clusters in the pack, or a thinned one. */
    const levels = Array.from({ length: lods - first }, (_, i) => first + i).filter((l) => !isle || l === first || l === first + 2);
    let thinned = null;
    const total0 = m[21 + first * 4];
    if (kind.thin && total0 > 3) {
      const [c0, cn] = [m[20 + first * 4], total0];
      const words = [];
      const light = [];
      const tris = [];
      let at = 0;
      for (let c = c0; c < c0 + cn; c++) {
        const [v0, t0, count] = [C[c * 8 + 5], C[c * 8 + 6], C[c * 8 + 7]];
        const nv = count & 255;
        words.push(V.subarray(v0 * 6, (v0 + nv) * 6));
        const own = M[k * 44 + 15] + v0 - M[k * 44 + 14];
        if (lit) light.push(L.subarray(own * 2, (own + nv) * 2));
        for (let t = t0; t < t0 + ((count >>> 8) & 255); t++) tris.push(at + (T[t] & 255), at + ((T[t] >>> 8) & 255), at + ((T[t] >>> 16) & 255));
        at += nv;
      }
      thinned = thin({ words: join(words), light: lit ? join(light) : null, tris: Uint32Array.from(tris) }, mf, (near && many(first) > kind.cheap ? near * 0.75 : kind.thin) / px[k], whole);
    }
    const lodAt = [];
    if (thinned) {
      const { b, bounds, words, light } = thinned;
      lodAt.push([n.clusters, b.meshletCount, Math.max(thinned.error, mf[22 + first * 4])]);
      levels.shift();
      for (let c = 0; c < b.meshletCount; c++) {
        const part = MeshoptClusterizer.extractMeshlet(b, c);
        const nv = part.vertices.length;
        const nt = part.triangles.length / 3;
        for (const v of part.vertices) {
          const o = thinned.first[v];
          out.vertices.push(words.subarray(o * 6, o * 6 + 6));
          if (lit) out.light.push(light.subarray(o * 2, o * 2 + 2));
        }
        if (lit) n.lights += nv;
        out.tris.push(Uint32Array.from({ length: nt }, (_, i) => part.triangles[i * 3] | (part.triangles[i * 3 + 1] << 8) | (part.triangles[i * 3 + 2] << 16)));
        const q = bounds[c];
        const r = new Uint32Array(8);
        new Float32Array(r.buffer).set([q.centerX, q.centerY, q.centerZ, q.radius + mf[3] * 2]);
        const s8 = (x) => Math.round(Math.min(1, Math.max(-1, x)) * 127) & 255;
        r[4] = s8(q.coneAxisX) | (s8(q.coneAxisY) << 8) | (s8(q.coneAxisZ) << 16);
        r[5] = n.vertices;
        r[6] = n.tris;
        const cut = m[13] & 8 ? 1 : Math.min(1, q.coneCutoff + 0.02);
        r[7] = nv | (nt << 8) | (Math.ceil((cut * 0.5 + 0.5) * 65535) << 16);
        out.clusters.push(r);
        n.vertices += nv;
        n.tris += nt;
        n.clusters++;
      }
    }
    for (const l of levels) {
      // A ready-made level that is no coarser than the thinned one has nothing to add.
      if (thinned && (mf[22 + l * 4] <= thinned.error || m[21 + l * 4] >= lodAt.at(-1)[1])) continue;
      const [c0, cn] = [m[20 + l * 4], m[21 + l * 4]];
      lodAt.push([n.clusters, cn, mf[22 + l * 4]]);
      for (let c = c0; c < c0 + cn; c++) {
        const r = C.slice(c * 8, c * 8 + 8);
        const [v0, t0, nv, nt] = [r[5], r[6], r[7] & 255, (r[7] >>> 8) & 255];
        out.vertices.push(V.subarray(v0 * 6, (v0 + nv) * 6));
        out.tris.push(T.subarray(t0, t0 + nt));
        if (lit) {
          const at = M[k * 44 + 15] + v0 - M[k * 44 + 14];
          out.light.push(L.subarray(at * 2, (at + nv) * 2));
          n.lights += nv;
        }
        r[5] = n.vertices;
        r[6] = n.tris;
        out.clusters.push(r);
        n.vertices += nv;
        n.tris += nt;
        n.clusters++;
      }
    }
    m.fill(0, 20, 44);
    lodAt.forEach(([c, count, off], l) => {
      m[20 + l * 4] = c;
      m[21 + l * 4] = count;
      mf[22 + l * 4] = (off * LOW.lodPixels) / kind.drawn;
    });
    m[12] = lodAt.length;
    m[14] = vertexAt;
    m[15] = lightAt;
    out.meshes.push(m);
    place[k] = n.meshes++;
  }
  out.instances = live.map((i) => {
    const r = I.slice(i, i + 20);
    r[12] = place[r[12]];
    return r;
  });
  n.instances = out.instances.length;
  const file = `low/${entry.id}.spk`;
  const sections = Object.fromEntries(Object.keys(pack.sections).map((k) => [k, join(out[k])]));
  savePack(path.join(to, file), { version: 1, baked: pack.head.baked, counts: n, meshes: NAMED.test(entry.id) ? pack.head.meshes.map(({ name }) => ({ name })) : [] }, sections);
  const whole = path.join(to, file);
  fs.writeFileSync(whole, gzipSync(fs.readFileSync(whole), { level: 9 }));
  entry.low = { file, bytes: fs.statSync(whole).size, counts: n, rev: revOf(to, file) };
  kept.add(`${entry.id}.spk`);
  before += entry.bytes;
  after += entry.low.bytes;
  for (const k of Object.keys(total)) total[k] += n[k];
  console.log(`${entry.id.padEnd(20)} ${(entry.bytes / 1e6).toFixed(2)} -> ${(entry.low.bytes / 1e6).toFixed(2)} MB, triangles ${entry.counts.tris} -> ${n.tris}, placed ${entry.counts.instances} -> ${n.instances}`);
}
for (const f of fs.readdirSync(path.join(to, "low"))) if (!kept.has(f)) fs.rmSync(path.join(to, "low", f));
// All vertices are one buffer, and a card need not allow more than this in one. Low is what such cards get: past it they
// would fall back to the old scene.
const most = 2 ** 27;
const held = total.vertices * 24;
if (held > most) throw new Error(`Low's vertices take ${(held / 1e6).toFixed(1)} MB and one buffer holds ${(most / 1e6).toFixed(1)}: thin more (--rock, --thin)`);
fs.writeFileSync(path.join(to, "scene.json"), JSON.stringify(scene));
const S = { vertices: 24, tris: 4, clusters: 32, lights: 8, meshes: 176, instances: 80 };
console.log(`together ${(before / 1e6).toFixed(1)} -> ${(after / 1e6).toFixed(1)} MB; on the card ${(Object.entries(total).reduce((s, [k, v]) => s + v * S[k], 0) / 1e6).toFixed(1)} MB (vertices ${(held / 1e6).toFixed(1)} of the ${(most / 1e6).toFixed(1)} one buffer may hold)`);
