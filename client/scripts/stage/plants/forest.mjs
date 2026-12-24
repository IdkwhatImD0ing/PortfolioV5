// Trees of the far slopes, peaks and gorge walls, seen from a hundred metres and more: whole trees in one mesh, drawn
// with the leaves, their trunks included. The last level is the tree's own picture on crossed boards.
import { add, chance, clamp, dot, materialId, Mesh, mix, mul, noise, sprays, square, sub, unit } from "./lib.mjs";
import { BARK_PATCH } from "./far.mjs";
import { FANS, fan, pine } from "./pine.mjs";

const NEEDLES = materialId("needles");
const LEAVES = materialId("leaves");
const UP = [0, 1, 0];
export const FOREST_ERRORS = [0, 0.38, 1.0];

/** Drawn as wide as a near tree and set out at a quarter of it: from there a few large bough ends make a whole crown. */
export const FOREST = [
  { id: "forest-a", seed: 601, height: 9.5, spread: 3.0, form: "tiers", storeys: 4, lumps: true, lean: 0.1, rise: 1, first: 0.34, boughs: 11, oneSided: 0.4, fanSize: 2.1, gap: 0.5, dead: 0, roots: 0 },
  { id: "forest-b", seed: 602, height: 7.4, spread: 3.2, lumps: true, lean: 0.4, rise: 1, first: 0.34, boughs: 10, oneSided: 0.7, fanSize: 2.1, gap: 0.5, dead: 0, roots: 0 },
  { id: "forest-c", seed: 603, height: 11.0, spread: 3.2, form: "umbrella", lumps: true, lean: 0.08, rise: 1, first: 0.52, boughs: 10, oneSided: 0.3, fanSize: 2.3, gap: 0.5, dead: 0, roots: 0 },
  { id: "forest-d", seed: 604, height: 6.0, spread: 3.2, form: "dome", lumps: true, lean: 0.25, rise: 0.9, first: 0.28, boughs: 12, oneSided: 0.3, fanSize: 2.0, gap: 0.5, dead: 0, roots: 0 },
  { id: "forest-e", seed: 605, height: 10.0, spread: 2.2, form: "dome", lumps: true, lean: 0.05, rise: 1, first: 0.16, boughs: 15, oneSided: 0.2, fanSize: 1.9, gap: 0.5, dead: 0, roots: 0 },
  { id: "round-tree-a", seed: 611, round: true, height: 6.0, spread: 2.6 },
  { id: "round-tree-b", seed: 612, round: true, height: 3.6, spread: 3.2 },
];

/** Bark from the patch in the needles' sheet, so a trunk needs no draw of its own. */
function trunk(m, points, radius, sides, tint) {
  const [x0, y0, w, h] = BARK_PATCH;
  const ids = [];
  points.forEach((p, i) => {
    const d = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]));
    const [s, u] = square(d, [0.1, 0.2, 1]);
    const row = [];
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * 6.28318;
      const o = add(mul(s, Math.cos(a)), u, Math.sin(a));
      row.push(m.vertex(add(p, o, radius(i / (points.length - 1))), o, [(x0 + (j / sides) * w) / 2048, (y0 + (i % 2) * h) / 2048], NEEDLES, [0.7, 0, 0, 0], tint));
    }
    ids.push(row);
  });
  for (let i = 0; i < ids.length - 1; i++) for (let j = 0; j < sides; j++) {
    m.tri(ids[i][j], ids[i + 1][j], ids[i][j + 1]);
    m.tri(ids[i][j + 1], ids[i + 1][j], ids[i + 1][j + 1]);
  }
}

function boards(m, far, material, H) {
  if (!far) return m.tri(0, 1, 2);
  for (const a of [0.3, 0.3 + Math.PI / 2]) {
    const x = [Math.cos(a), 0, Math.sin(a)];
    m.board(far.side, [0, 0, 0], x, UP, material, (p) => unit([p[0], (p[1] - H * 0.5) * 0.7 + 1.5, p[2]]), (p, b) => [0.6 + 0.4 * b, 0, 0, clamp(p[1] / H) * 0.5]);
  }
}

export function forestTree(o, farOf) {
  const m = new Mesh(o.id);
  const far = farOf("needles", o.id);
  if (o.round) {
    // A broad crown of several lumps on a short trunk.
    const rng = chance(o.seed);
    const H = o.height;
    const list = sprays("leaves", "spray");
    const lumps = Array.from({ length: 6 }, (_, i) => {
      const a = i * 2.39996;
      const r = o.spread * 0.52 * Math.sqrt(i / 6);
      return { c: [Math.cos(a) * r, H * mix(0.78, 0.52, i / 6) + rng.bell(0.2), Math.sin(a) * r], r: o.spread * rng.range(0.42, 0.56) };
    });
    [[0, 16, 5.0, 2], [FOREST_ERRORS[1], 6, 7.4, 2], [FOREST_ERRORS[2], 2, 10, 2]].forEach(([error, n, size, cuts], lod) => {
      m.level(lod, error);
      trunk(m, [[0, -0.6, 0], [0.12, H * 0.22, 0.05], [-0.05, H * 0.5, 0.1]], (t) => 0.2 - 0.12 * t, lod ? 3 : 4, [0.7, 0.7, 0.7]);
      for (const l of lumps) for (let i = 0; i < n; i++) {
        const e = 1 - ((i + 0.5) / n) * 1.5;
        const a = i * 2.39996 + rng.bell(0.3);
        const q = Math.sqrt(Math.max(0, 1 - e * e));
        const out = [Math.cos(a) * q, e, Math.sin(a) * q];
        const x = unit(add(add(out, UP, 0.35), [rng.bell(0.3), rng.bell(0.3), rng.bell(0.3)]));
        const [side, up] = square(x);
        const b = rng.range(-1, 1);
        const g = 0.86 + rng.range(-0.14, 0.14);
        m.spray(rng.pick(list), add(add(l.c, out, l.r * (1 + 0.3 * noise(out[0] * 2 + o.seed, out[1] * 2, out[2] * 2))), x, -0.17 * size), x, add(mul(side, Math.cos(b)), up, Math.sin(b)), {
          size, cuts, material: LEAVES, tint: [g * 0.92, g, g * 0.95],
          normal: (p, f) => unit(add(add(unit(sub(p, add(l.c, UP, -0.4))), dot(f, out) < 0 ? mul(f, -1) : f, 0.3), UP, 0.15)),
          masks: (p, t) => [clamp(mix(0.35, 1, t) * mix(0.6, 1, p[1] / H)), 0, 0, clamp(p[1] / H) * 0.6],
        });
      }
    });
    return m;
  }
  const t = pine(o);
  const line = t.lines[0];
  const thin = (pts, n) => Array.from({ length: n }, (_, i) => pts[Math.round((i / (n - 1)) * (pts.length - 1))]);
  const ends = new Map(FANS.map((k) => [k.id, null]));
  const endOf = (id) => {
    if (!ends.get(id)) ends.set(id, fan(FANS.find((k) => k.id === id), (q) => farOf("needles", q)).leaves);
    return ends.get(id);
  };
  const H = o.height;
  // Bough ends as three pictures each (as sprays while those pictures are still to be drawn), then a third of them larger, then the tree as two pictures.
  m.level(0, 0);
  trunk(m, thin(line.pts, 5), line.r, 4, [0.8, 0.76, 0.72]);
  for (const l of t.lines.slice(1).filter((q) => q.r(0.2) > 0.05).slice(0, 7)) trunk(m, thin(l.pts, 3), l.r, 3, [0.72, 0.66, 0.62]);
  const dark = (f) => f.tint.map((v) => v * mix(0.72, 1, clamp((f.matrix[7] / H - 0.25) * 1.5)));
  const bend = (p) => clamp(p[1] / H) * 0.35;
  for (const f of t.fans) m.copy(endOf(f.kind), far ? 3 : 2, f.matrix, { tint: dark(f), shade: mix(0.55, 1, clamp(f.tint[1])), bend });
  m.level(1, FOREST_ERRORS[1]);
  trunk(m, thin(line.pts, 3), line.r, 3, [0.8, 0.76, 0.72]);
  t.fans.forEach((f, i) => {
    if (i % 3) return;
    const big = f.matrix.map((v, k) => (k % 4 === 3 ? v : v * 1.45));
    m.copy(endOf(f.kind), far ? 4 : 2, big, { tint: dark(f), shade: mix(0.55, 1, clamp(f.tint[1])), bend });
  });
  m.level(2, FOREST_ERRORS[2]);
  boards(m, far, NEEDLES, H);
  return m;
}

/** A stand of small trees and scrub for the slopes furthest off, where one instance has to cover many metres. */
export const GROVES = [
  { id: "grove-a", seed: 631, n: 11, r: 4.6 },
  { id: "grove-b", seed: 632, n: 8, r: 3.6 },
  { id: "grove-c", seed: 633, n: 14, r: 5.4 },
];
export function grove(o, farOf) {
  const rng = chance(o.seed);
  const m = new Mesh(o.id);
  const kinds = FOREST.map((f) => ({ f, mesh: forestTree(f, farOf) }));
  const trees = Array.from({ length: o.n }, (_, i) => {
    // Denser on one side than on the other, tall ones inside, scrub at the rim.
    const a = i * 2.39996 + rng.bell(0.5);
    const q = Math.sqrt((i + 0.4) / o.n);
    const k = q > 0.72 && rng() < 0.6 ? rng.pick(kinds.filter((t) => t.f.round)) : rng.pick(kinds.filter((t) => !t.f.round));
    const s = (k.f.round ? rng.range(0.28, 0.46) : rng.range(0.27, 0.42) * mix(1.15, 0.8, q)) * (8 / Math.max(6, k.f.height)) ** 0.5;
    const turn = rng.range(0, 6.28);
    const x = [Math.cos(turn) * s, 0, Math.sin(turn) * s];
    const l = rng.range(0.8, 1.1);
    return { k, at: [x[0], 0, -x[2], Math.cos(a) * q * o.r * (Math.cos(a) > 0 ? 1 : 0.7), 0, s, 0, -0.35, x[2], 0, x[0], Math.sin(a) * q * o.r], tint: [l * rng.range(0.95, 1.08), l, l * rng.range(0.9, 1)] };
  });
  [[0, 1, 1], [0.13, 2, 1], [0.6, 2, 2]].forEach(([error, level, step], lod) => {
    m.level(lod, error);
    for (const t of trees.filter((_, i) => i % step === 0)) m.copy(t.k.mesh, level, step > 1 ? t.at.map((v, i) => (i % 4 === 3 ? v : v * 1.3)) : t.at, { tint: t.tint });
  });
  return m;
}
