// Lays the scene's banners, flags and ribbons flat and numbers them, so that the page can hang them in its wind
// (src/stage/scene/cloths.ts, passes/cloth.ts). Blender built them already blown; what is kept is where on the cloth
// every vertex lies: tears, ragged hems, sewn emblems, colours and levels of detail stay as they were.
//
//   node scripts/stage/cloth.mjs [scene folder]      then build-scene.mjs
//
// Run it again whenever one of these packs has been built anew. A pack that has been done already is left alone.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { buildMesh, MESH, readPack, savePack } from "./pack-lib.mjs";

const dir = process.argv[2] ?? "public/sect/stage";
const load = (f) => import(pathToFileURL(path.resolve(f)).href);
const { CLOTHS, MAX_CLOTHS } = await load("src/stage/scene/cloths.ts");

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Even numbers around zero (about a third of them beyond 1), always the same for the same place. */
const roll = (a, b) => {
  const h = (k) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  return (h(1) + h(2) + h(3) + h(4) - 2) * 1.73;
};

// ---- three rows of four, row after row
const mul = (a, b) => {
  const out = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0));
  return out;
};
const at = (m, [x, y, z]) => [0, 4, 8].map((r) => m[r] * x + m[r + 1] * y + m[r + 2] * z + m[r + 3]);
/** A plan from its three axes and its origin. */
const plan = (x, y, z, o) => [0, 1, 2].flatMap((r) => [x[r], y[r], z[r], o[r]]);
const axis = (m, c) => [m[c], m[c + 4], m[c + 8]];
const sizeOf = (m) => Math.hypot(m[0], m[4], m[8]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => a.map((v) => v / (Math.hypot(...a) || 1));

/**
 * Turns the old place into the new one. A cloth hangs on an arm that stands in the same pack: it takes the arm's turn, so
 * that its edge runs along the wood it is tied to, and keeps the point it hung from.
 */
function onArm(old, arms, hangsAt) {
  const o = at(old, hangsAt);
  const near = arms.map((m) => [Math.hypot(m[3] - o[0], m[7] - o[1], m[11] - o[2]), m]).sort((a, b) => a[0] - b[0])[0]?.[1];
  const s = sizeOf(old);
  if (!near) return mul(old, [1, 0, 0, hangsAt[0], 0, 1, 0, hangsAt[1], 0, 0, 1, hangsAt[2]]);
  // Its left stays left.
  const way = Math.sign(dot(axis(near, 0), axis(old, 0))) || 1;
  const [x, y, z] = [0, 1, 2].map((c) => unit(axis(near, c)).map((v) => v * s * (c === 1 ? 1 : way)));
  return Object.assign(plan(x, y, z, o), { way });
}

// ---- the kinds of cloth, by who built them. `flat(v)` says where on the cloth a vertex lies: [x, y], y downwards from 0.
//      v: { p: place, uv, tint } as built. What is sewn on has its own uv, that counts from the tied edge down.
/** gate/monuments.py cloth(): uv is the flat sheet, before its weave was loosened towards the hem and its tail was cut. */
const sheet = (cells, swallow) => (v, { wide, long }) => {
  if (v.uv[1] < 0) return [v.uv[0], v.uv[1]];
  const [across, down] = [v.uv[0] / wide, 1 - v.uv[1] / long];
  const loose = smooth(0.45, 0.9, down);
  const inside = Math.abs(across) < 0.49 ? 1 : 0;
  const [i, k] = [Math.round(across * cells[0] * 2), Math.round(down * cells[1])];
  const cut = 1 - swallow * (1 - Math.abs(across) * 2) * smooth(0.6, 1, down);
  return [v.uv[0] + roll(i, k) * 0.22 * (wide / cells[0]) * loose * inside, -long * Math.min(1, down * cut + (down < 0.999 ? roll(k, i + 91) * 0.35 * (1 / cells[1]) * loose : 0))];
};
/** arena_kit.py streamer_long(): narrow at the knot, a notch cut in its end. */
const ribbon = (rows) => (v, { wide, long }) => {
  const s = v.uv[1] / long;
  const k = v.uv[0] / wide;
  const notch = Math.max(0, s * rows - (rows - 2)) / 2;
  return [v.uv[0] * (0.55 + 0.45 * smooth(0, 0.1, s)) * (1 - 0.35 * smooth(0.8, 1, s)), -v.uv[1] + (Math.abs(k) < 0.3 ? notch * (long / rows) * 1.4 : 0)];
};
/** terrace/parts.py streamer(): the knot is built with it and stays where it is. */
const streamer = (v, { wide, long }) => {
  const s = v.uv[1] / long;
  const last = s > 0.99 ? [0.16, 0, 0.09, 0][Math.round((v.uv[0] / wide) * 3)] : 0;
  return [(v.uv[0] - wide / 2) * Math.min(1, 0.25 + 3 * s), -v.uv[1] + last];
};
/** formation_parts.py sheet(): the letters have no uv, so both are read back from the shape. */
const element = (v) => {
  const [W, H] = [3.3, 8.6];
  const w = (13.5 - v.p[1]) / H;
  return [((v.p[0] - 0.35 - 0.55 * w * w) / (W * (1 - 0.05 * w)) - 0.5) * W, -w * H];
};
/** forge/relics.py command_flag(), lay() backwards. Along the staff is across the cloth here, and along the flag is down it. */
const command = (v) => {
  const [L, x0, top] = [2.55, -0.95, 1.42];
  const [x, z, y] = [v.p[0], v.p[1], -v.p[2]];
  let [q0, q1] = [x - x0 - 0.05, top - z];
  for (let i = 0; i < 30; i++) {
    const u = q0 / L;
    const ph = u * 7.2 + q1 * 0.5;
    const amp = 0.07 + 0.3 * u;
    // What is sewn on stands off the cloth along its face.
    const nx = (-amp * Math.cos(ph) * 7.2) / L;
    const off = v.sewn ? 0.022 * v.sewn : 0;
    q0 = (x + (nx / Math.hypot(nx, 1)) * off - x0 - 0.05) / (0.95 - 0.02 * Math.abs(Math.sin(ph)));
    q1 = top - 0.16 * u * u * L * 0.5 + 0.03 * Math.sin(u * 9 + q1 * 2) - z;
  }
  return y > 99 ? [0, 0] : [q1 - 2.35 / 2, -Math.max(0, q0)];
};

/** Width and length from the uv: how wide it was cut either side of its middle, how long above its hem. */
const cut = (all) => ({ wide: 2 * Math.max(...all.map((v) => Math.abs(v.uv[0]))), long: Math.max(...all.map((v) => v.uv[1])) });
const GATE = { mesh: /^cloth\.flag\d/, arms: /^arm\d/, hangs: () => [0, 0, 0], size: cut, off: 0.014 };
/**
 * pack: { first: the number of its first cloth, room: how many numbers are kept for it, hang: [...] }.
 * mesh, sewn: names; arms: what it is tied to; hangs(size): the point it hangs by, in the old plan; to(old, size, by): its new plan; by: the thing it lies by (the end of the silk that falls over the stone).
 */
const PACKS = {
  "arena-banners": { first: 0, room: 44, hang: [{ kind: "arena", mesh: /^arena\.cloth\d/, sewn: /^arena\.sewn\d/, arms: /^arena\.arm/, hangs: () => [0, 26, 0], size: cut, off: 0.02, drop: 0.055, flat: (v, { long }) => [v.uv[0], v.uv[1] < 0 ? v.uv[1] : v.uv[1] - long] }] },
  "gate-monuments": { first: 44, room: 14, hang: [{ ...GATE, kind: "gate", mesh: /^cloth\.flag1/, flat: sheet([32, 40], 0.1) }, { ...GATE, kind: "gate", mesh: /^cloth\.flag[02]/, flat: sheet([32, 40], 0) }] },
  "mission-site": { first: 58, room: 10, hang: [{ ...GATE, kind: "mission", mesh: /^cloth\.flag0/, flat: sheet([28, 36], 0) }, { ...GATE, kind: "mission", mesh: /^cloth\.flag1/, flat: sheet([28, 36], 0.08) }] },
  "forge-site": { first: 68, room: 8, hang: [{ ...GATE, kind: "court", mesh: /^court\.cloth\.flag0/, arms: /^court\.arm/, flat: sheet([20, 24], 0) }, { ...GATE, kind: "court", mesh: /^court\.cloth\.flag1/, arms: /^court\.arm/, flat: sheet([20, 24], 0.1) }] },
  "forge-relics": { first: 76, room: 2, hang: [{ kind: "command", mesh: /cloth\.flag$/, size: () => ({ wide: 2.56, long: 2.6 }), off: 0.022, flat: command, both: true, to: (old) => mul(old, plan([0, -1, 0], [-1, 0, 0], [0, 0, -1], [-0.9, 1.42 - 2.35 / 2, 0])) }] },
  "formation-plaza": { first: 78, room: 5, hang: [{ kind: "element", mesh: /^formation\.cloth\d/, size: () => ({ wide: 3.3, long: 8.6 }), off: 0.02, flat: element, both: true, to: (old) => mul(old, [1, 0, 0, 2, 0, 1, 0, 13.5, 0, 0, 1, 0.12]) }] },
  "arena-sword": { first: 83, room: 5, hang: [{ kind: "ribbon", mesh: /^arena\.strip\d/, size: cut, off: 0, flat: ribbon(40), to: (old) => mul(old, plan([0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 22, 0])) }] },
  "summit-crag": { first: 88, room: 2, hang: [{ kind: "bell-ribbon", mesh: /^summit\.ribbon/, size: cut, off: 0, flat: ribbon(36), by: /^summit\.sash/, to: (old, _, sash) => plan(axis(old, 1), axis(old, 2), axis(old, 0), at(sash, [0.86, 0.04, 1.44])) }] },
};
// The streamers knotted to bridges and rails.
const knotted = (first, room, mesh) => ({ first, room, hang: [{ kind: "streamer", mesh, knot: true, off: 0, flat: streamer, size: (all) => ({ wide: Math.max(...all.map((v) => v.uv[0])), long: Math.max(...all.map((v) => v.uv[1])) }), to: (old) => old }] });
PACKS["arena-bridge"] = knotted(90, 28, /^arena\.streamer\d/);
PACKS["bridge-arches"] = knotted(118, 20, /^streamer\d/);
PACKS["bridge-rest"] = knotted(138, 4, /^streamer\d/);
// The rags on the posts of the great gate, one mesh a post.
PACKS["gate-paifang"] = { first: 142, room: 20, hang: [{ kind: "rag", mesh: /^cloth\.rag/, post: /^cloth\.sash/ }] };

/** Vertices of one mesh, and for each whether it belongs to the piece that blows (a knot is a piece of its own). */
function verticesOf(M, V, T, C, k) {
  const o = k * 44;
  const Mf = new Float32Array(M.buffer, M.byteOffset, M.length);
  const from = M[o + 14];
  const to = o + 44 < M.length ? M[o + 58] : V.length / 6;
  const all = [];
  for (let i = from; i < to; i++) {
    const [a, b, , u] = V.subarray(i * 6, i * 6 + 4);
    all.push({ i, p: [a & 0xffff, a >>> 16, b & 0xffff].map((q, c) => Mf[o + c] + Mf[o + 3] * q), uv: [Mf[o + 8] + Mf[o + 10] * (u & 0xffff), Mf[o + 9] + Mf[o + 11] * (u >>> 16)], bend: V[i * 6 + 4] >>> 24 });
  }
  const tris = [];
  for (let l = 0; l < M[o + 12]; l++)
    for (let c = M[o + 20 + l * 4]; c < M[o + 20 + l * 4] + M[o + 21 + l * 4]; c++) {
      const [v0, t0, n] = [C[c * 8 + 5], C[c * 8 + 6], (C[c * 8 + 7] >>> 8) & 255];
      for (let t = t0; t < t0 + n; t++) tris.push([T[t] & 255, (T[t] >>> 8) & 255, (T[t] >>> 16) & 255].map((x) => v0 + x - from));
    }
  return { all, tris };
}

/** Marks the vertices of every loose piece that has a bend somewhere. */
function blowing(all, tris) {
  const up = new Map();
  const root = (x) => {
    while (up.get(x) !== x) x = up.get(x);
    return x;
  };
  const key = (v) => v.p.map((x) => x.toFixed(3)).join();
  for (const v of all) up.set(key(v), key(v));
  for (const t of tris) for (const c of [1, 2]) up.set(root(key(all[t[c]])), root(key(all[t[0]])));
  const live = new Set(all.filter((v) => v.bend > 0).map((v) => root(key(v))));
  for (const v of all) v.live = live.has(root(key(v)));
}

/** Rewrites one mesh as the flat cloth. Returns how long and wide it is. */
function flatten(M, V, T, C, k, h, kindId, size) {
  const o = k * 44;
  const Mf = new Float32Array(M.buffer, M.byteOffset, M.length);
  const Cf = new Float32Array(C.buffer, C.byteOffset, C.length);
  const { all, tris } = verticesOf(M, V, T, C, k);
  if (h.knot) blowing(all, tris);
  else for (const v of all) v.live = true;
  size ??= h.size(all.filter((v) => v.live));
  for (const v of all) if (h.both) v.sewn = 0;
  const lay = () => {
    for (const v of all) {
      if (h.sewing) [v.flat, v.side] = ontoSheet(v.p, size.sheet);
      else v.flat = v.live ? h.flat(v, size) : [v.p[0], v.p[1]];
    }
  };
  lay();
  // Which way each vertex looks: the way its triangles are wound on the flat cloth.
  const way = new Float64Array(all.length);
  const wind = () => {
    way.fill(0);
    for (const [a, b, c] of tris) {
      const [p, q, r] = [all[a].flat, all[b].flat, all[c].flat];
      const s = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      way[a] += s;
      way[b] += s;
      way[c] += s;
    }
  };
  wind();
  const sewnOn = sewnParts(all, tris, h);
  if (h.both) {
    all.forEach((v, i) => (v.sewn = sewnOn[i] ? Math.sign(way[i]) || 1 : 0));
    lay();
  }
  // What is sewn on both sides lies on the side it looks to. Emblems are wound anyhow: which side of the sheet they were
  // laid on, the old sheet knows.
  const finest = tris.slice(0, tris.length - later(M, C, o)).map((t) => t.map((x) => all[x]));
  if (!h.both && !h.sewing && sewnOn.includes(true)) {
    const on = new Set(all.filter((_, i) => sewnOn[i]));
    const under = finest.filter((t) => !t.some((v) => on.has(v)));
    for (const v of on) v.side = ontoSheet(v.p, under)[1];
  }
  const side = (v, i) => v.side ?? (Math.sign(way[i]) || 1);
  const place = all.map((v, i) => (v.live ? [v.flat[0], v.flat[1], sewnOn[i] ? h.off * side(v, i) : 0] : v.p));
  const lo = [0, 1, 2].map((c) => Math.min(...place.map((p) => p[c])));
  const hi = [0, 1, 2].map((c) => Math.max(...place.map((p) => p[c])));
  const step = Math.max(...lo.map((v, c) => hi[c] - v), 1e-6) / 65535;
  all.forEach((v, i) => {
    const q = place[i].map((x, c) => Math.min(65535, Math.max(0, Math.round((x - lo[c]) / step))));
    const w = v.i * 6;
    V[w] = (q[0] | (q[1] << 16)) >>> 0;
    if (v.live) {
      // Looking out of the face or into it, no occlusion of its own (that was the old folds'), all of it blows.
      V[w + 1] = (q[2] | (255 << 16)) >>> 0;
      V[w + 2] = ((V[w + 2] & 0xff000000) | (way[i] < 0 ? 0 : 0x800800)) >>> 0;
      V[w + 4] = ((V[w + 4] & 0x00ffff00) | 0xff0000ff) >>> 0;
    } else {
      V[w + 1] = (q[2] | (V[w + 1] & 0xffff0000)) >>> 0;
      V[w + 4] = (V[w + 4] & 0x00ffffff) >>> 0;
    }
  });
  const far = Math.max(...place.map((p) => Math.abs(p[0]) + Math.abs(p[1]) * 1.02)) + h.off + 0.05;
  Mf.set([...lo, step, 0, 0, 0, far], o);
  M[o + 13] = M[o + 13] | MESH.wind | MESH.twoSided | MESH.cloth;
  Mf.set([size.wide, size.long, kindId + 1, CLOTHS[Math.max(kindId, 0)].end ?? 1], o + 16);
  for (let l = 0; l < M[o + 12]; l++)
    for (let c = M[o + 20 + l * 4]; c < M[o + 20 + l * 4] + M[o + 21 + l * 4]; c++) {
      const [v0, nv] = [C[c * 8 + 5], C[c * 8 + 7] & 255];
      let r = 0;
      for (let i = v0; i < v0 + nv; i++) r = Math.max(r, Math.abs(place[i - all[0].i][0]) + Math.abs(place[i - all[0].i][1]) * 1.02);
      Cf.set([0, 0, 0, r + h.off + 0.05], c * 8);
      // No cone: it is seen from both sides.
      C[c * 8 + 7] = ((C[c * 8 + 7] & 0xffff) | (65535 << 16)) >>> 0;
    }
  return { ...size, sheet: h.sewn ? finest : undefined };
}
/** Triangles of all levels but the finest. */
function later(M, C, o) {
  let n = 0;
  for (let l = 1; l < M[o + 12]; l++) for (let c = M[o + 20 + l * 4]; c < M[o + 20 + l * 4] + M[o + 21 + l * 4]; c++) n += (C[c * 8 + 7] >>> 8) & 255;
  return n;
}
/** Where on the flat cloth something lies that was built on the blown one, and on which side of it. Its uv does not say: in one of the two layers they are mixed up. */
function ontoSheet(p, sheet) {
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let best = [Infinity, [0, 0], 1];
  for (const [a, b, c] of sheet) {
    const [u, v, w] = [minus(b.p, a.p), minus(c.p, a.p), minus(p, a.p)];
    const n = cross(u, v);
    const nn = dot(n, n);
    if (nn < 1e-12) continue;
    // Its foot on the triangle, held to the triangle's own ground.
    let [s, t] = [dot(cross(w, v), n) / nn, dot(cross(u, w), n) / nn].map((x) => Math.min(1, Math.max(0, x)));
    if (s + t > 1) [s, t] = [s / (s + t), t / (s + t)];
    const off = Math.hypot(...w.map((x, i) => x - s * u[i] - t * v[i]));
    if (off >= best[0]) continue;
    const mix = (i) => a.flat[i] + s * (b.flat[i] - a.flat[i]) + t * (c.flat[i] - a.flat[i]);
    const wound = (b.flat[0] - a.flat[0]) * (c.flat[1] - a.flat[1]) - (b.flat[1] - a.flat[1]) * (c.flat[0] - a.flat[0]);
    best = [off, [mix(0), mix(1)], Math.sign(dot(w, n) * wound) || 1];
  }
  return [best[1], best[2]];
}

/** Which vertices are sewn on the cloth and not part of it. */
function sewnParts(all, tris, h) {
  if (h.sewing) return all.map(() => true);
  // An emblem's uv counts from the tied edge down, so it is below zero (gate/monuments.py).
  if (!h.both) return all.map((v) => v.uv[1] < 0);
  // The formation's letters were built without uv.
  if (h.kind === "element") return all.map((v) => Math.abs(v.uv[0]) < 1e-4 && Math.abs(v.uv[1]) < 1e-4 && v.p[1] < 13.45);
  // 令: on the pennant itself and its teeth the uv is the place on the cloth, on the letter it is something else.
  const up = all.map((_, i) => i);
  const root = (x) => {
    while (up[x] !== x) x = up[x] = up[up[x]];
    return x;
  };
  for (const [a, b, c] of tris) {
    up[root(b)] = root(a);
    up[root(c)] = root(a);
  }
  const off = new Map();
  all.forEach((v, i) => off.set(root(i), [...(off.get(root(i)) ?? []), Math.hypot(v.flat[0] + 2.35 / 2 - v.uv[1], -v.flat[1] - v.uv[0])]));
  return all.map((_, i) => {
    const list = off.get(root(i));
    return list.reduce((a, b) => a + b, 0) / list.length > 0.06;
  });
}

// ---- meshes that are built anew
/** A vertex of a new mesh: place on the flat cloth, which way it looks, uv, material, masks, tint. */
const words4 = (w) => [w & 255, (w >>> 8) & 255, (w >>> 16) & 255, w >>> 24];
function meshOf(name, verts, levels) {
  const lods = levels.slice(1);
  const built = buildMesh(
    {
      name,
      positions: Float32Array.from(verts.flatMap((v) => v.p)),
      normals: Float32Array.from(verts.flatMap((v) => [0, 0, v.face])),
      uvs: Float32Array.from(verts.flatMap((v) => v.uv)),
      materials: Uint8Array.from(verts.map((v) => v.material)),
      masks: Uint8Array.from(verts.flatMap((v) => v.masks)),
      tint: Uint8Array.from(verts.flatMap((v) => v.tint)),
      indices: Uint32Array.from(levels[0].tris.flat()),
    },
    { lods: lods.map((l) => ({ indices: Uint32Array.from(l.tris.flat()), error: l.error })), wind: true, twoSided: true },
  );
  return built;
}
/** Marks a new mesh as cloth, the way flatten() does with an old one. */
function asCloth(built, size, kindId, off) {
  const f = new Float32Array(built.record.buffer);
  const c = new Float32Array(built.clusters.buffer);
  const far = size.wide / 2 + size.long * 1.02 + off + 0.05;
  f.set([0, 0, 0, far], 4);
  built.record[13] |= MESH.cloth;
  f.set([size.wide, size.long, kindId + 1, CLOTHS[Math.max(kindId, 0)].end ?? 1], 16);
  for (let o = 0; o < c.length; o += 8) c.set([0, 0, 0, far], o);
  return built;
}
/**
 * An emblem is made of a few large triangles, and on cloth that curves the middle of those lies behind it. Cuts them until
 * no side is longer than `most`; from afar the old ones do.
 */
function finer(name, M, V, T, C, k, most) {
  const o = k * 44;
  const Mf = new Float32Array(M.buffer, M.byteOffset, M.length);
  const verts = [];
  const seen = new Map();
  const levels = [];
  for (let l = 0; l < M[o + 12]; l++) {
    const tris = [];
    for (let c = M[o + 20 + l * 4]; c < M[o + 20 + l * 4] + M[o + 21 + l * 4]; c++) {
      const [v0, t0, n] = [C[c * 8 + 5], C[c * 8 + 6], (C[c * 8 + 7] >>> 8) & 255];
      for (let t = t0; t < t0 + n; t++)
        tris.push(
          [T[t] & 255, (T[t] >>> 8) & 255, (T[t] >>> 16) & 255].map((x) => {
            const w = V.subarray((v0 + x) * 6, (v0 + x) * 6 + 6);
            const key = w.join();
            if (!seen.has(key)) {
              seen.set(key, verts.length);
              const p = [w[0] & 0xffff, w[0] >>> 16, w[1] & 0xffff].map((q, i) => Mf[o + i] + Mf[o + 3] * q);
              verts.push({ p, face: (w[2] & 0xffffff) === 0 ? -1 : 1, uv: [Mf[o + 8] + Mf[o + 10] * (w[3] & 0xffff), Mf[o + 9] + Mf[o + 11] * (w[3] >>> 16)], material: w[2] >>> 24, masks: words4(w[4]), tint: words4(w[5]) });
            }
            return seen.get(key);
          }),
        );
    }
    // Written once more than a level finer: how far its triangles' middles may be off now.
    levels.push({ tris, error: Math.max(0.02 * (l + 1), Mf[o + 22 + l * 4]) });
  }
  let tris = levels[0].tris;
  for (let pass = 0; pass < 6; pass++) {
    const halves = new Map();
    const half = (a, b) => {
      const [i, j] = a < b ? [a, b] : [b, a];
      const [u, v] = [verts[i], verts[j]];
      if (Math.hypot(u.p[0] - v.p[0], u.p[1] - v.p[1]) <= most) return -1;
      const key = i * 1e6 + j;
      if (!halves.has(key)) {
        const mid = (x, y) => x.map((q, c) => (q + y[c]) / 2);
        halves.set(key, verts.push({ ...u, p: mid(u.p, v.p), uv: mid(u.uv, v.uv), masks: mid(u.masks, v.masks).map(Math.round), tint: mid(u.tint, v.tint).map(Math.round) }) - 1);
      }
      return halves.get(key);
    };
    const next = [];
    for (const [a, b, c] of tris) {
      const [x, y, z] = [half(a, b), half(b, c), half(c, a)];
      // Goes round the corners and the new points between them, as a fan.
      const ring = [a, x, b, y, c, z].filter((i) => i >= 0);
      const from = x >= 0 && z < 0 ? ring.indexOf(x) : z >= 0 ? ring.indexOf(z) : y >= 0 ? ring.indexOf(y) : 0;
      if (x >= 0 && y >= 0 && z >= 0) next.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]);
      else for (let i = 1; i < ring.length - 1; i++) next.push([ring[from], ring[(from + i) % ring.length], ring[(from + i + 1) % ring.length]]);
    }
    tris = next;
    if (!halves.size) break;
  }
  return meshOf(name, verts, [{ tris, error: 0 }, ...levels]);
}

/** gate/props.py strips(): each mesh is four or five ribbons tied round a post. Every one becomes a cloth of its own. */
function ragsOf(M, V, T, C, k, inst, post) {
  const { all, tris } = verticesOf(M, V, T, C, k);
  const up = all.map((_, i) => i);
  const root = (x) => {
    while (up[x] !== x) x = up[x] = up[up[x]];
    return x;
  };
  const at0 = new Map();
  all.forEach((v, i) => {
    const key = v.p.map((x) => x.toFixed(3)).join();
    if (at0.has(key)) up[root(i)] = root(at0.get(key));
    else at0.set(key, i);
  });
  for (const [a, b, c] of tris) {
    up[root(b)] = root(a);
    up[root(c)] = root(a);
  }
  const strips = new Map();
  all.forEach((v, i) => strips.set(root(i), [...(strips.get(root(i)) ?? []), v]));
  return [...strips.values()].map((list) => {
    const [wide, long] = [0, 1].map((c) => Math.max(...list.map((v) => v.uv[c])));
    const tied = list.filter((v) => v.uv[1] < 1e-3);
    const pin = at(inst, [0, 1, 2].map((c) => tied.reduce((s, v) => s + v.p[c], 0) / tied.length));
    const out = unit([pin[0] - post.at[0], 0, pin[2] - post.at[2]]);
    const near = post.thick + 0.04;
    const y = [0, 1, 0];
    const x = [y[1] * out[2], 0, -y[1] * out[0]];
    const now = plan(x, y, out, [post.at[0] + out[0] * near, pin[1], post.at[2] + out[2] * near]);
    // The old ribbon is one strip of quads: too few to fold across. Its colours by how far down they are.
    const [nx, ny] = [4, 24];
    const rows = [...list].sort((a, b) => a.uv[1] - b.uv[1]);
    const verts = [];
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const [u, t] = [i / nx - 0.5, j / ny];
        const like = rows.reduce((a, b) => (Math.abs(b.uv[1] - t * long) < Math.abs(a.uv[1] - t * long) ? b : a));
        const w = V.subarray(like.i * 6, like.i * 6 + 6);
        const masks = words4(w[4]);
        // Its end is frayed: threads of different length.
        const frayed = t > 0.9 ? roll(i, long * 10) * 0.05 : 0;
        verts.push({ p: [u * wide * (1 - 0.45 * t ** 3), -long * Math.min(1, t * (1 - Math.abs(frayed))), 0], face: 1, uv: [(u + 0.5) * wide, t * long], material: w[2] >>> 24, masks: [255, masks[1], masks[2], 255], tint: words4(w[5]) });
      }
    const grid = (s) => {
      const out = [];
      for (let j = 0; j < ny; j += s)
        for (let i = 0; i < nx; i += s) {
          const [a, b, c, d] = [j * (nx + 1) + i, (j + s) * (nx + 1) + i, (j + s) * (nx + 1) + i + s, j * (nx + 1) + i + s];
          out.push([a, b, c], [a, c, d]);
        }
      return out;
    };
    return { size: { wide, long }, now, near, built: meshOf("cloth.rag.strip", verts, [{ tris: grid(1), error: 0 }, { tris: grid(2), error: 0.012 }, { tris: grid(4), error: 0.05 }]) };
  });
}

/** The pack's sections with some meshes exchanged (`swap`: number -> new mesh, or null for none) and others added at the end. */
function rebuilt(head, { V, T, C, L, M }, swap, add) {
  const out = { vertices: [], tris: [], clusters: [], light: [], meshes: [] };
  const n = { vertices: 0, tris: 0, clusters: 0, lights: 0, meshes: 0 };
  const names = [];
  const put = (name, tris, record, v, t, c, l) => {
    const [r, k] = [record.slice(), c.slice()];
    for (let o = 0; o < k.length; o += 8) {
      k[o + 5] += n.vertices;
      k[o + 6] += n.tris;
    }
    r[14] = n.vertices;
    r[15] = n.lights;
    for (let i = 0; i < r[12]; i++) r[20 + i * 4] += n.clusters;
    out.vertices.push(v);
    out.tris.push(t);
    out.clusters.push(k);
    out.light.push(l);
    out.meshes.push(r);
    names.push({ name, tris });
    n.vertices += v.length / 6;
    n.tris += t.length;
    n.clusters += k.length / 8;
    n.lights += l.length / 2;
    n.meshes++;
  };
  const none = new Uint32Array(0);
  for (let k = 0; k < M.length / 44; k++) {
    const o = k * 44;
    const { name, tris } = head.meshes[k];
    if (swap.has(k)) {
      const b = swap.get(k);
      if (b) put(name, b.lods.map((l) => l.tris), b.record, b.vertices, b.tris, b.clusters, none);
      else put(name, [], new Uint32Array(44), none, none, none, none);
      continue;
    }
    const lods = M[o + 12];
    const [c0, c1] = [M[o + 20], M[o + 20 + (lods - 1) * 4] + M[o + 21 + (lods - 1) * 4]];
    const [v0, v1] = [M[o + 14], o + 44 < M.length ? M[o + 58] : V.length / 6];
    const [t0, t1] = [C[c0 * 8 + 6], C[c1 * 8 - 2] + ((C[c1 * 8 - 1] >>> 8) & 255)];
    const r = M.slice(o, o + 44);
    for (let i = 0; i < lods; i++) r[20 + i * 4] -= c0;
    const c = C.slice(c0 * 8, c1 * 8);
    for (let i = 0; i < c.length; i += 8) {
      c[i + 5] -= v0;
      c[i + 6] -= t0;
    }
    put(name, tris, r, V.subarray(v0 * 6, v1 * 6), T.subarray(t0, t1), c, r[13] & MESH.lit ? L.subarray(M[o + 15] * 2, (M[o + 15] + v1 - v0) * 2) : none);
  }
  for (const b of add) put(b.name, b.lods.map((l) => l.tris), b.record, b.vertices, b.tris, b.clusters, none);
  const join = (list) => {
    const all = new Uint32Array(list.reduce((s, a) => s + a.length, 0));
    let o = 0;
    for (const a of list) {
      all.set(a, o);
      o += a.length;
    }
    return all;
  };
  return { counts: n, names, sections: Object.fromEntries(Object.entries(out).map(([key, list]) => [key, join(list)])) };
}

let kinds = 0;
for (const [id, job] of Object.entries(PACKS)) {
  const file = path.join(dir, `${id}.spk`);
  const pack = readPack(file);
  const [V, T, C, L, M, I] = ["vertices", "tris", "clusters", "light", "meshes", "instances"].map(pack.words);
  const If = new Float32Array(I.buffer, I.byteOffset, I.length);
  const names = pack.head.meshes.map((m) => m.name);
  if (names.some((_, k) => M[k * 44 + 13] & MESH.cloth)) {
    console.log(`${id}: done already`);
    continue;
  }
  const places = (test) => {
    const out = [];
    for (let i = 0; i < I.length; i += 20) if (test.test(names[I[i + 12]])) out.push(i);
    return out;
  };
  const rows = (i) => Array.from(If.subarray(i, i + 12));
  const [swap, add, more] = [new Map(), [], []];
  const gone = new Set();
  let number = job.first;
  for (const h of job.hang) {
    const kindId = CLOTHS.findIndex((c) => c.name === h.kind);
    if (h.post) {
      const posts = places(h.post).map((i) => ({ at: [If[i + 3], If[i + 7], If[i + 11]], thick: Math.abs(new Float32Array(M.buffer, M.byteOffset, M.length)[I[i + 12] * 44]) }));
      for (const i of places(h.mesh)) {
        const post = posts.sort((a, b) => Math.hypot(a.at[0] - If[i + 3], a.at[2] - If[i + 11]) - Math.hypot(b.at[0] - If[i + 3], b.at[2] - If[i + 11]))[0];
        for (const s of ragsOf(M, V, T, C, I[i + 12], rows(i), post)) {
          const r = I.slice(i, i + 20);
          const f = new Float32Array(r.buffer);
          f.set(s.now);
          r[12] = names.length + add.length;
          r[13] = (r[13] | ((number + 1) << 8)) >>> 0;
          // Not a beginning in time, as for what sways, but how far off the middle of its post it is tied.
          f[16] = s.near;
          f[17] = 1;
          number++;
          more.push(r);
          add.push(asCloth(s.built, s.size, kindId, 0));
          console.log(`${id} rag: ${s.size.wide.toFixed(2)} x ${s.size.long.toFixed(2)} m`);
        }
        swap.set(I[i + 12], null);
        gone.add(i);
      }
      continue;
    }
    const sizes = new Map();
    const arms = h.arms ? places(h.arms).map(rows) : [];
    const made = [];
    names.forEach((name, k) => {
      if (h.mesh.test(name)) sizes.set(k, flatten(M, V, T, C, k, h, kindId, undefined));
    });
    const of = places(h.mesh);
    for (const i of of) {
      const old = rows(i);
      const size = sizes.get(I[i + 12]);
      const now = h.to ? h.to(old, size, h.by && rows(places(h.by)[0])) : onArm(old, arms, h.hangs(size));
      if (h.drop) for (const r of [0, 1, 2]) now[r * 4 + 3] -= now[r * 4 + 1] * h.drop;
      made.push({ old, now, number, name: names[I[i + 12]] });
      If.set(now, i);
      I[i + 13] = (I[i + 13] | ((number + 1) << 8)) >>> 0;
      // What it does not need, a beginning in time, says which way round it hangs on its arm.
      If[i + 16] = now.way ?? 1;
      number++;
    }
    if (h.sewn) {
      // The emblem of a cloth has its name with another word, and stands in the same place.
      const words = [h.mesh, h.sewn].map((r) => /\\\.(\w+?)\\d/.exec(r.source)[1]);
      names.forEach((name, k) => {
        if (!h.sewn.test(name)) return;
        const size = sizes.get(names.indexOf(name.replace(words[1], words[0])));
        flatten(M, V, T, C, k, { ...h, sewing: true }, -1, size);
        swap.set(k, asCloth(finer(name, M, V, T, C, k, 0.12), size, -1, h.off));
      });
      for (const i of places(h.sewn)) {
        const old = rows(i);
        const under = made.find((m) => m.name === names[I[i + 12]].replace(words[1], words[0]) && m.old.every((v, c) => Math.abs(v - old[c]) < 1e-3));
        if (!under) throw new Error(`${names[I[i + 12]]} is sewn on nothing`);
        If.set(under.now, i);
        I[i + 13] = (I[i + 13] | ((under.number + 1) << 8)) >>> 0;
      }
    }
    for (const [k, s] of sizes) console.log(`${id} ${names[k]}: ${s.wide.toFixed(2)} x ${s.long.toFixed(2)} m, ${of.filter((i) => I[i + 12] === k).length} of them`);
  }
  kinds += number - job.first;
  if (number > job.first + job.room || number > MAX_CLOTHS) throw new Error(`${id} has more cloths than numbers are kept for it`);
  let { head } = pack;
  let sections = { ...pack.sections, vertices: V, clusters: C, meshes: M, instances: I };
  if (swap.size) {
    const list = [];
    for (let i = 0; i < I.length; i += 20) if (!gone.has(i)) list.push(...I.subarray(i, i + 20));
    for (const r of more) list.push(...r);
    const all = rebuilt(head, { V, T, C, L, M }, swap, add);
    sections = { ...all.sections, instances: Uint32Array.from(list) };
    head = { ...head, meshes: all.names, counts: { ...all.counts, instances: list.length / 20 } };
  }
  const squeezed = fs.readFileSync(file).readUInt16BE(0) === 0x1f8b;
  savePack(file, head, sections);
  if (squeezed) fs.writeFileSync(file, gzipSync(fs.readFileSync(file), { level: 9 }));
}
console.log(`${kinds} cloths`);
