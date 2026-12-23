// The woods, by the stand: a dozen and more trees of different kinds in one mesh, so that one placing covers some hundred
// square metres. A tree is a trunk and a few round bodies, and round each body lies a picture of a whole crown (crowns.py):
// clumps of leaves with light heads and dark gaps, which is what one sees of a tree from fifty metres and more. Ragged
// clumps stand out of the bodies near by; from far one body is left, and the trunk goes last of all.
import fs from "node:fs";
import { shell } from "../plants/crowns.mjs";
import { BARK_PATCH } from "../plants/far.mjs";
import { add, chance, clamp, cross, materialId, Mesh, mix, mul, noise, sprays, square, sub, unit } from "../plants/lib.mjs";

const UP = [0, 1, 0];
const SHEET = 2048;
const dye = (a, b) => a.map((v, i) => v * b[i]);
/** Metres a level of the far woods may be off; with one pixel to spare they change over at some 620, 1000 and 1800 metres. */
const ERRORS = [0, 0.27, 0.44, 0.78];

/** Where the pictures of crowns lie in the ivy sheet: { at: [x, y], r } in its pixels. */
const PICTURES = JSON.parse(fs.readFileSync("scripts/stage/green/crowns.json", "utf8"));
const IVY = materialId("ivy");
/** A picture is a crown unrolled round its top as far down as this. */
const DOWN = 2.25;
/** What the fourth byte of a tint tells the shader: a soft body that frays at its rim, bunch by bunch (surface.ts, leaf). */
const BODY = 210;

/**
 * A round body with a crown's picture on it. c: its middle; r: half axes; rings: how far down from the top each ring of
 * points lies, in degrees; low: how far it reaches down, in shares of r[1]; dark: light left on its underside; open: light
 * that gets to it at all; bump: how lumpy; star: how far every other point of a ring is drawn in, for a fir's boughs; hem: how wide the lowest ring is; crest: how high its
 * very top stands, or few points would make a cone of it.
 */
function crown(m, { c, r, yaw = 0, rings, sides, seed = 1, pic = "broad-a", tint = [1, 1, 1], low = 1.2, dark = 0.3, bump = 0.24, open = 1, star = 0, hem = 1, crest = 1 }) {
  const o = PICTURES[pic];
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  const spin = seed * 1.7;
  const keep = m.mark;
  m.mark = BODY;
  const put = (th, a, draw = 1) => {
    const d = [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)];
    const k = draw * (1 + bump * (noise(d[0] * 1.6 + seed * 3.1, d[1] * 1.6 + seed, d[2] * 1.6) + 0.5 * noise(d[0] * 3.1, d[1] * 3.1 + seed * 5, d[2] * 3.1)));
    const q = [d[0] * r[0] * k, d[1] * r[1] * k * (d[1] < 0 ? low : th < 0.01 ? crest : 1), d[2] * r[2] * k];
    const turn = (v) => [v[0] * cy - v[2] * sy, v[1], v[0] * sy + v[2] * cy];
    const n = turn(unit(add(unit([d[0] / r[0], d[1] / r[1], d[2] / r[2]]), UP, 0.12)));
    const w = o.r * 0.95 * Math.min(1, th / DOWN);
    const lift = clamp(d[1] * 0.5 + 0.5);
    return m.vertex(add(c, turn(q)), n, [(o.at[0] + Math.cos(a + spin) * w) / SHEET, (o.at[1] + Math.sin(a + spin) * w) / SHEET], IVY, [mix(dark, 1, lift ** 0.8) * open, 0, 0, 0], mul(tint, mix(0.74, 1.10, lift)));
  };
  const top = put(0, 0);
  let last = null;
  rings.forEach((g, i) => {
    const row = Array.from({ length: sides }, (_, j) => put(((g - (j % 2) * star * 34) * Math.PI) / 180, ((j + (i % 2) * 0.5) / sides) * 6.28318, (1 - (j % 2) * star) * (i && i === rings.length - 1 ? hem : 1)));
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      if (!last) m.tri(top, row[k], row[j]);
      else if (i % 2) {
        m.tri(last[j], last[k], row[j]);
        m.tri(last[k], row[k], row[j]);
      } else {
        m.tri(last[j], last[k], row[k]);
        m.tri(last[j], row[k], row[j]);
      }
    }
    last = row;
  });
  m.mark = keep;
}

/** A ragged clump of leaves that stands out of a body: a square picture at p, facing along `out`. */
function tuft(m, p, out, half, spinBy, pic, tint, normal, light) {
  const o = PICTURES[pic];
  const [s0, u0] = square(out);
  const x = add(mul(s0, Math.cos(spinBy)), u0, Math.sin(spinBy));
  const y = cross(out, x);
  const k = 0.97;
  const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const q = add(add(p, x, a * half * k), y, b * half * k);
    return m.vertex(q, normal(q), [(o.at[0] + a * o.r * k) / SHEET, (o.at[1] - b * o.r * k) / SHEET], IVY, [light, 0, 0, 0], tint);
  });
  m.tri(v[0], v[1], v[2]);
  m.tri(v[0], v[2], v[3]);
}

/** A trunk from below the ground up into the crown. points: from foot to top. From far two crossed blades are enough. */
function trunk(m, points, r0, lod, tint) {
  const [x0, y0, w, h] = BARK_PATCH;
  const mat = materialId("needles");
  const uv = (a, b) => [(x0 + a * w) / SHEET, (y0 + b * h) / SHEET];
  if (lod > 1) {
    const [a, b] = [points[0], points[points.length - 1]];
    for (const d of [[1, 0, 0], [0, 0, 1]]) m.tri(...[add(a, d, -r0 * 1.3), add(a, d, r0 * 1.3), b].map((p, i) => m.vertex(p, unit(add([0.5, 0.4, 0.5], d, i ? 0.6 : -0.6)), uv(i / 2, i === 2 ? 1 : 0), mat, [0.6, 0, 0, 0], tint)));
    return;
  }
  const sides = lod ? 3 : 4;
  const rows = points.map((p, i) => Array.from({ length: sides + 1 }, (_, j) => {
    const a = (j / sides) * 6.28318;
    const o = [Math.cos(a), 0, Math.sin(a)];
    return m.vertex(add(p, o, mix(r0, 0.4 * r0, i / (points.length - 1))), o, uv(j / sides, i % 2), mat, [0.65, 0, 0, 0], tint);
  }));
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < sides; j++) {
    m.tri(rows[i - 1][j], rows[i][j], rows[i - 1][j + 1]);
    m.tri(rows[i - 1][j + 1], rows[i][j], rows[i][j + 1]);
  }
}

/**
 * The kinds of the far woods. H: height, R: half width of the crown, metres; pics: what lies on
 * them; tufts: the ragged clumps that stand out; tint: their green.
 */
const KINDS = {
  /** 栲, 樟: the broad evergreen crowns that make the closed roof of the wood. */
  broad: { H: [4.8, 7.4], R: [2.3, 3.3], pics: ["broad-a", "broad-c"], tufts: ["tuft-a", "tuft-b"], tint: [0.71, 0.77, 0.66] },
  /** Fresh green and rounder. */
  light: { H: [4.2, 6.2], R: [1.9, 2.8], pics: ["broad-b", "broad-a"], tufts: ["tuft-b", "tuft-a"], tint: [1.04, 1.03, 0.68] },
  /** 黃山松: flat clouds of needles, one over the other. */
  pine: { H: [5.8, 8.6], R: [2.3, 3.2], pics: ["pine-a"], tufts: ["tuft-pine"], tint: [0.74, 0.82, 0.80] },
  /** 杉: dark points that break the skyline. */
  fir: { H: [7.0, 11.0], R: [1.45, 2.05], pics: ["pine-a"], tufts: ["tuft-pine"], tint: [0.56, 0.68, 0.70] },
  /** 竹: plumes of light yellow green that hang over. */
  bamboo: { H: [5.4, 8.0], R: [1.2, 1.7], pics: ["broad-c"], tufts: ["tuft-b"], tint: [1.02, 1.05, 0.64] },
  scrub: { H: [1.4, 2.6], R: [1.4, 2.2], pics: ["broad-c", "broad-b"], tufts: ["tuft-b", "tuft-a"], tint: [0.86, 0.94, 0.84], bush: true },
};
/**
 * The kinds of the woods at the flight's feet, seen from 60 to 400 metres. form(rng): bodies as [x, y, z, half width], in
 * shares of R and H; thick: their height to their width; low: how far down they reach. There one sees what a mountain wood is made of:
 * old crowns heaped from many heads, slim dark spires in groups, canes, and bushes that close the ground between them. A tree
 * keeps its bodies from level to level (keep: how many of them, a level), so that nothing jumps where two levels meet.
 */
const NEAR_KINDS = {
  /** The old trees that stand over all others: a dome of domes. */
  old: { H: [9.0, 12.5], R: [3.7, 5.0], pics: ["broad-a", "broad-c", "broad-b"], tufts: ["tuft-a", "tuft-b"], tint: [0.62, 0.72, 0.55], thick: 0.84, keep: [9, 9, 9, 4], form: (r) => heap(r, 6, 0.80, 0.47).concat([[0.62, 0.40, -0.42, 0.38], [-0.66, 0.42, 0.34, 0.38]].map((l) => jog(l, r))) },
  broad: { H: [5.4, 8.0], R: [2.4, 3.3], pics: ["broad-a", "broad-c"], tufts: ["tuft-a", "tuft-b"], tint: [0.73, 0.82, 0.60], thick: 0.92, keep: [5, 5, 4, 1], form: (r) => heap(r, 4, 0.74, 0.58) },
  light: { H: [4.8, 7.0], R: [2.0, 2.9], pics: ["broad-b", "broad-a"], tufts: ["tuft-b", "tuft-a"], tint: [1.00, 1.02, 0.60], thick: 0.98, keep: [4, 4, 3, 1], form: (r) => heap(r, 3, 0.74, 0.62) },
  /** 黃山松. */
  pine: { H: [6.4, 9.0], R: [2.5, 3.4], pics: ["pine-a"], tufts: ["tuft-pine"], tint: [0.60, 0.74, 0.70], thick: 0.40, keep: [6, 6, 5, 2], flat: true, form: (r) => [[0.1, 0.94, 0, 0.54], [-0.46, 0.76, 0.14, 0.58], [0.48, 0.66, -0.2, 0.62], [-0.1, 0.55, 0.52, 0.60], [-0.36, 0.44, -0.44, 0.58], [0.40, 0.36, 0.36, 0.50]].map((l) => jog(l, r)) },
  /** 杉: they stand together, slim and almost black. */
  spire: { H: [9.0, 13.5], R: [1.6, 2.3], pics: ["pine-a"], tufts: ["tuft-pine"], tint: [0.44, 0.58, 0.58], spire: true, keep: [7, 6, 5, 3] },
  /** 竹: every plume leans out over its own foot. */
  cane: { H: [6.5, 9.5], R: [1.7, 2.4], pics: ["broad-c", "broad-b"], tufts: ["tuft-b"], tint: [1.08, 1.14, 0.56], thick: 1.15, keep: [5, 5, 4, 2], form: (r) => [[0.1, 0.84, 0, 0.44], [0.55, 0.66, 0.2, 0.46], [-0.5, 0.70, 0.28, 0.44], [0.05, 0.52, -0.52, 0.50], [-0.15, 0.40, 0.42, 0.52]].map((l) => jog(l, r)) },
  /** What a broad tree comes to on a rock's head or ledge: green down to its foot, for a ball on a stalk is a toy. */
  shrub: { H: [4.4, 7.0], R: [2.8, 4.2], pics: ["broad-c", "broad-a"], tufts: ["tuft-b", "tuft-a"], tint: [0.70, 0.82, 0.58], thick: 0.84, keep: [4, 4, 3, 1], bush: true, low: 1.5, form: (r) => [[0, 0.58, 0, 0.60], [0.5, 0.34, 0.25, 0.52], [-0.45, 0.38, 0.30, 0.54], [-0.05, 0.32, -0.55, 0.52]].map((l) => jog(l, r)) },
  bush: { H: [1.7, 3.0], R: [1.5, 2.5], pics: ["broad-c", "broad-b"], tufts: ["tuft-b", "tuft-a"], tint: [0.74, 0.86, 0.66], thick: 0.72, bush: true, keep: [2, 2, 1, 1], form: (r) => [[0, 0.42, 0, 0.72], [0.55, 0.30, 0.3, 0.52]].map((l) => jog(l, r)) },
};
/** One body on top and n round it, those first that hold the shape alone. top: how high, in shares of H; w: their half width in shares of R. */
function heap(r, n, top, w) {
  const turn = r.range(0, 6.28);
  const out = [jog([0, top, 0, w], r, 0.6)];
  for (let i = 0; i < n; i++) {
    const a = turn + (((i * 2) % n) + (i * 2 >= n && n % 2 === 0 ? 1 : 0)) * (6.2832 / n);
    const far = 1 - w * 0.92;
    out.push(jog([Math.cos(a) * far, top * r.range(0.62, 0.86), Math.sin(a) * far, w * r.range(0.82, 1.08)], r, 0.7));
  }
  return out;
}
const jog = ([x, y, z, w], r, k = 1) => [x + k * r.range(-0.14, 0.14), y + 0.05 * k * r.range(-1, 1), z + k * r.range(-0.14, 0.14), w * r.range(0.86, 1.14)];
/** Trunks go this far into the ground, metres: where the ground falls away under a stand they are what holds its rim. */
export const ROOT = 2.6;

/**
 * Puts one tree of the far woods into the mesh, as one body wide enough for all it has; a pine keeps two clouds and a fir its
 * points. rough: for the second level. t: { kind, p, turn, size, tint, seed, light (how free it stands, 0 to 1) }
 */
function plantTree(m, t, rough) {
  const k = KINDS[t.kind];
  const rng = chance(t.seed);
  const H = rng.range(...k.H) * t.size;
  const R = rng.range(...k.R) * t.size;
  const lean = [rng.bell(0.05) * H, 0, rng.bell(0.05) * H];
  // Its head stands a little aside.
  const [hx, hz] = [rng.range(-0.14, 0.14), rng.range(-0.14, 0.14)];
  const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
  const at = ([x, y, z]) => add(t.p, [(x * c - z * s) * R + lean[0] * y, y * H, (x * s + z * c) * R + lean[2] * y]);
  const [flat, fir, tall] = [t.kind === "pine", t.kind === "fir", t.kind === "bamboo"];
  let lumps = [[0, tall ? 0.56 : 0.50, 0, 1.0]];
  if (fir) lumps = rough ? [[0, 0.17, 0, 1.0]] : [[0, 0.24, 0, 1.08], [0, 0.48, 0, 0.80], [0, 0.72, 0, 0.5]];
  else if (flat) lumps = rough ? [[0, 0.60, 0, 1.0]] : [[hx, 0.80, hz, 0.72], [-hx, 0.50, 0, 1.0]];
  const top = Math.max(...lumps.map((l) => l[1]));
  const base = mul(dye(k.tint, t.tint), rng.range(0.9, 1.1));
  if (!k.bush && (!rough || flat)) {
    const r0 = (fir ? 0.020 : flat ? 0.026 : tall ? 0.022 : 0.028) * H + 0.03;
    trunk(m, [add(t.p, UP, -ROOT), at([0.5 * hx, flat || fir ? 0.9 : 0.6, 0.5 * hz])], r0, 2, mul([0.80, 0.86, 0.84], 0.62 * rng.range(0.8, 1.2)));
  }
  lumps.forEach((l, i) => {
    const q = at(l);
    const rx = l[3] * R;
    const ry = (fir ? (rough ? 0.82 : 0.29) : flat ? (rough ? 0.30 : 0.17) : 0.44) * H * rng.range(0.92, 1.1);
    // Lower bodies stand in the shade of the upper ones and of the neighbours.
    const open = mix(0.56, 1, clamp((l[1] / top - 0.5) * 2)) * mix(0.8, 1, t.light);
    const tone = mul(base, mix(0.80, 1.08, clamp(l[1] / top)));
    const pic = k.pics[(t.seed + i) % k.pics.length];
    // How far down the rings of points lie, and how many points one has.
    const [rings, sides] = rough ? (fir ? [[100], 4] : [[46, 106], 4]) : fir ? [[100], 6] : flat ? [[58, 104], 5] : [[50, 114], 5];
    crown(m, { c: q, r: [rx, ry, rx * rng.range(0.8, 1.0)], yaw: t.turn + i * 1.9, rings, sides, seed: (t.seed % 40) + i * 3, pic, tint: tone, low: flat ? 0.6 : fir ? 0.7 : rough ? 3.4 : 2.1, hem: flat ? 1 : 0.8, crest: fir ? 1 : rough ? 0.80 : 0.88, dark: flat ? 0.24 : 0.2, open, bump: fir ? 0.2 : flat ? 0.3 : 0.32, star: fir && !rough ? 0.26 : 0 });
    if (rough || flat || fir) return;
    for (let a = 0; a < 2; a++) {
      const e = mix(-0.15, 0.8, (a * 0.618034 + i * 0.37 + 0.2 * rng()) % 1);
      const w = a * 2.39996 + i * 1.3 + rng.bell(0.35);
      const h = Math.sqrt(1 - e * e);
      const d = [Math.cos(w) * h, e, Math.sin(w) * h];
      const p = add(q, [d[0] * rx, d[1] * ry, d[2] * rx], 0.86);
      // Not flat on the body and not on end: tipped, so that its rim breaks the outline from wherever one looks.
      const out = unit(add(unit([d[0] / rx, d[1] / ry, d[2] / rx]), [rng.bell(0.5), 0.35 + rng.bell(0.3), rng.bell(0.5)]));
      const half = clamp(rx * 0.66, 0.35, 1.9) * rng.range(0.8, 1.2);
      tuft(m, p, out, half, rng.range(0, 6.28), rng.pick(k.tufts), mul(tone, rng.range(0.94, 1.2)), (v) => unit(add(sub(v, add(q, UP, -0.35 * ry)), UP, 0.2)), clamp(mix(0.55, 1, e * 0.5 + 0.5) * open));
    }
  });
  return { H, R };
}

/** One level of a tree of the near woods. t as for plantTree, and root: how far its trunk goes into the ground. */
function growTree(m, t, lod) {
  const k = NEAR_KINDS[t.kind];
  const rng = chance(t.seed);
  const H = rng.range(...k.H) * t.size;
  const R = rng.range(...k.R) * t.size;
  const lean = [rng.bell(k.spire ? 0.02 : 0.045) * H, 0, rng.bell(k.spire ? 0.02 : 0.045) * H];
  const base = mul(dye(k.tint, t.tint), rng.range(0.92, 1.08));
  // A young tree is one round head from the third level on.
  const n = t.size < 0.66 && !k.spire && !k.flat && lod > 1 ? 1 : k.keep[lod];
  // A spire's tiers share out its height, however many are left.
  const all = k.spire ? Array.from({ length: n }, (_, i) => {
    const y = mix(0.14, 0.78, i / (n - 1));
    return [rng.bell(0.05), y, rng.bell(0.05), (1.03 - y) ** 0.8 * 1.10 * rng.range(0.88, 1.12)];
  }) : k.form(rng);
  const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
  const at = ([x, y, z]) => add(t.p, [(x * c - z * s) * R + lean[0] * y, y * H, (x * s + z * c) * R + lean[2] * y]);
  const top = Math.max(...all.map((l) => l[1]));
  let lumps = all.slice(0, n);
  // What stands for more than itself is wider.
  const wide = k.spire ? 1 : Math.min(1.5, (all.length / n) ** 0.32);
  const one = n === 1 && !k.bush;
  if (one) lumps = [[0, 0.56, 0, 1.02]];
  // From some three hundred metres on a young tree's trunk is lost among the others.
  if (!k.bush && (lod < 2 || t.size > [0, 0, 0.66, 0.9][lod] || k.flat)) {
    const foot = add(t.p, UP, -(t.root ?? ROOT));
    const r0 = (k.spire ? 0.017 : k.flat ? 0.024 : t.kind === "cane" ? 0.016 : 0.027) * H + 0.03;
    const knee = add(at([0, 0.42, 0]), [rng.bell(0.05) * H, 0, rng.bell(0.05) * H]);
    const head = at([0.5 * all[0][0], k.flat || k.spire ? 0.9 : 0.62, 0.5 * all[0][2]]);
    trunk(m, lod === 0 ? [foot, knee, head] : [foot, head], r0, lod, mul([0.74, 0.84, 0.88], 0.46 * rng.range(0.8, 1.2)));
  }
  lumps.forEach((l, i) => {
    const own = chance(t.seed + 31 * i + 7);
    const q = at(l);
    const rx = l[3] * R * wide;
    const ry = (k.spire ? (1.28 / n) * H : one ? 0.40 * H : rx * k.thick) * own.range(0.93, 1.08);
    // The heads of an old tree stand in the light, what grows under it in its shade.
    const high = clamp(l[1] / top);
    const open = mix(0.50, 1, k.spire ? 0.35 + 0.65 * high : clamp((high - 0.45) * 2)) * mix(0.62, 1, t.light);
    const tone = mul(base, mix(0.78, 1.10, high) * own.range(0.92, 1.10));
    const [rings, sides, tufts] = k.spire ? [[[62, 103], 8, 2], [[101], 8, 1], [[101], 7, 0], [[100], 5, 0]][lod]
      : k.flat ? [[[52, 100], 7, 3], [[56, 104], 6, 1], [[58, 104], 5, 1], [[58, 104], 4, 0]][lod]
      : k.bush && !k.low ? [[[52, 108], 6, 2], [[54, 108], 5, 1], [[98], 5, 0], [[98], 4, 0]][lod]
      : [[[40, 78, 120], 7, 3], [[46, 112], 6, 2], [[52, 114], 5, t.size > 0.8 ? 1 : 0], [[50, 112], 4, 0]][lod];
    crown(m, { c: q, r: [rx, ry, rx * own.range(0.84, 1.0)], yaw: t.turn + i * 1.9, rings, sides, seed: (t.seed % 40) + i * 3, pic: k.pics[(t.seed + i) % k.pics.length], tint: tone, low: k.low ?? (k.flat ? 0.6 : k.spire ? 0.5 : one ? 1.7 : 1.15), crest: k.spire || k.flat ? 1 : [1, 0.96, 0.92, 0.88][lod], dark: k.flat ? 0.22 : 0.16, open, bump: k.spire ? 0.22 : k.flat ? 0.3 : 0.34, star: k.spire ? [0.26, 0.24, 0.16, 0][lod] : 0 });
    for (let a = 0; a < tufts; a++) {
      const e = k.flat ? 0.05 + 0.5 * own() : k.spire ? -0.1 + 0.3 * own() : mix(-0.1, 0.8, (a * 0.618034 + i * 0.37 + 0.2 * own()) % 1);
      const w = a * 2.39996 + i * 1.3 + own.bell(0.35);
      const h = Math.sqrt(1 - e * e);
      const d = [Math.cos(w) * h, e, Math.sin(w) * h];
      const p = add(q, [d[0] * rx, d[1] * ry, d[2] * rx], 0.86);
      const out = unit(add(unit([d[0] / rx, d[1] / ry, d[2] / rx]), [own.bell(0.5), 0.35 + own.bell(0.3), own.bell(0.5)]));
      const half = clamp(rx * (k.flat ? 0.62 : k.spire ? 0.72 : 0.72), 0.35, 2.0) * own.range(0.8, 1.2);
      tuft(m, p, out, half, own.range(0, 6.28), own.pick(k.tufts), mul(tone, own.range(0.94, 1.2)), (v) => unit(add(sub(v, add(q, UP, -0.35 * ry)), UP, 0.2)), clamp(mix(0.55, 1, e * 0.5 + 0.5) * open));
    }
  });
  return { H, R };
}

/** Each stand is made for a gentle and for a steep slope that rises towards +x: metres up a metre. */
export const SLOPES = [0.3, 0.85];
/** The small ones hold on where it is steeper still. */
const STEEP = [0.3, 0.85, 1.35];

/** The stands of the far woods, which the flight never comes nearer than 420 metres. mix: how likely each kind is; r: half its width; close: how far two crowns stand off, 1 where they just touch. */
export const STANDS = [
  { id: "wood-a", seed: 11, r: 10.5, close: 0.68, mix: { broad: 9, light: 4, fir: 1.2, pine: 1 } },
  { id: "wood-b", seed: 12, r: 11, close: 0.70, mix: { broad: 8, light: 2, fir: 3.0, pine: 1.5 } },
  { id: "wood-c", seed: 13, r: 9.5, close: 0.68, mix: { broad: 6, light: 7, bamboo: 1 } },
  { id: "pines-a", seed: 21, r: 10, close: 0.72, mix: { pine: 9, broad: 2, fir: 1, scrub: 2 } },
  { id: "pines-b", seed: 22, r: 8.5, close: 0.76, mix: { pine: 8, scrub: 4 } },
  { id: "firs", seed: 31, r: 9, close: 0.80, mix: { fir: 7, broad: 4 } },
  { id: "bamboos", seed: 41, r: 9, close: 0.88, mix: { bamboo: 12, light: 1 } },
  // For the edges of clearings, ledges and crests: a loose handful.
  { id: "few-a", seed: 51, r: 6, close: 1.0, mix: { broad: 3, pine: 3, scrub: 4 } },
  { id: "few-b", seed: 52, r: 5, close: 1.0, mix: { light: 3, scrub: 5, pine: 1 } },
  { id: "few-c", seed: 53, r: 6.5, close: 1.05, mix: { fir: 4, pine: 4, scrub: 3 } },
  // One crown of its own colour: maples and blossom among the green.
  { id: "round", seed: 61, r: 3.2, close: 0.9, mix: { light: 1 }, plain: true },
];

/**
 * The stands at the flight's feet. plan: what grows there, the oldest first, as [kind, how many, sizes, how far two crowns
 * stand off]; each is thrown until it fits, and the bushes close what is left.
 */
export const NEAR_STANDS = [
  { id: "near-old-a", seed: 111, r: 8.6, plan: [["old", 1, [0.98, 1.2], 0.6], ["spire", 2, [0.75, 1.1], 0.8], ["broad", 5, [0.75, 1.15], 0.66], ["light", 2, [0.7, 1.05], 0.66], ["broad", 6, [0.42, 0.66], 0.62], ["bush", 16, [0.7, 1.25], 0.56]] },
  { id: "near-old-b", seed: 112, r: 8.8, plan: [["old", 2, [0.70, 0.95], 0.62], ["light", 4, [0.7, 1.1], 0.66], ["broad", 4, [0.6, 1.0], 0.66], ["light", 4, [0.4, 0.6], 0.6], ["bush", 16, [0.7, 1.2], 0.56]] },
  { id: "near-mixed", seed: 113, r: 8.4, plan: [["broad", 4, [0.95, 1.3], 0.66], ["pine", 2, [0.8, 1.1], 0.7], ["light", 5, [0.55, 0.95], 0.64], ["broad", 6, [0.45, 0.75], 0.62], ["bush", 16, [0.7, 1.2], 0.56]] },
  { id: "near-spires", seed: 114, r: 8.0, plan: [["spire", 9, [0.55, 1.28], 0.78], ["broad", 3, [0.7, 1.05], 0.7], ["broad", 5, [0.4, 0.7], 0.64], ["bush", 14, [0.7, 1.2], 0.56]] },
  { id: "near-pines", seed: 115, r: 8.2, plan: [["pine", 2, [1.15, 1.45], 0.7], ["pine", 5, [0.6, 1.0], 0.7], ["spire", 2, [0.6, 0.95], 0.8], ["broad", 3, [0.45, 0.8], 0.66], ["bush", 16, [0.7, 1.3], 0.58]] },
  { id: "near-canes", seed: 116, r: 7.6, slopes: [0.55], plan: [["cane", 13, [0.65, 1.2], 0.68], ["broad", 1, [0.8, 1.1], 0.7], ["bush", 12, [0.6, 1.0], 0.56]] },
  // Right under the flight, small enough that a phone need not keep its second level.
  { id: "near-close", seed: 120, r: 6.2, plan: [["old", 1, [0.64, 0.80], 0.6], ["broad", 2, [0.8, 1.05], 0.64], ["light", 2, [0.6, 0.9], 0.62], ["broad", 3, [0.44, 0.62], 0.6], ["bush", 13, [0.7, 1.25], 0.54]] },
  // For ledges, crests and wherever a whole stand does not fit.
  { id: "near-few-a", seed: 117, r: 4.8, slopes: STEEP, plan: [["pine", 2, [0.65, 1.1], 0.7], ["spire", 1, [0.5, 0.8], 0.8], ["broad", 2, [0.4, 0.7], 0.66], ["bush", 8, [0.7, 1.2], 0.6]] },
  { id: "near-few-b", seed: 118, r: 4.6, slopes: STEEP, plan: [["broad", 2, [0.7, 1.05], 0.66], ["light", 2, [0.5, 0.85], 0.66], ["bush", 9, [0.7, 1.2], 0.6]] },
  // Two or three of one colour: maples and blossom among the green (woods.mjs gives it to them).
  { id: "near-round", seed: 119, r: 3.6, plain: true, plan: [["light", 1, [1.05, 1.3], 0.6], ["light", 2, [0.6, 0.9], 0.6]] },
  // Undergrowth: what closes the ground where no tree would fit.
  { id: "brush", seed: 71, r: 3.4, slopes: STEEP, plan: [["bush", 10, [0.6, 1.25], 0.56]] },
];
/** Metres a level of theirs may be off: they change over at some 140, 290 and 820 metres. */
const NEAR_ERRORS = [0, 0.060, 0.125, 0.36, 0.62, 1.1];
/** The trees of such a stand, thrown out one after the other. */
function planted(o, slope, rng) {
  const trees = [];
  for (const [kind, many, sizes, close] of o.plan) {
    const k = NEAR_KINDS[kind];
    for (let i = 0, set = 0; i < 900 && set < many; i++) {
      const a = rng.range(0, 6.2832);
      const q = Math.sqrt(rng()) * o.r * (kind === "old" ? 0.6 : 1);
      if (q > o.r * (0.82 + 0.18 * Math.sin(a * 3 + o.seed) + 0.1 * Math.sin(a * 5 + o.seed * 2))) continue;
      const p = [Math.cos(a) * q, slope * Math.cos(a) * q, Math.sin(a) * q];
      // The first of a kind is the largest.
      const size = many > 1 ? mix(sizes[1], sizes[0], clamp((set + rng()) / many)) : rng.range(...sizes);
      const half = mix(...k.R, 0.5) * size;
      if (trees.some((t) => Math.hypot((t.p[0] - p[0]) * Math.hypot(1, slope), t.p[2] - p[2]) < (Math.min(t.half, 3.4) + half) * close)) continue;
      const l = rng.range(0.72, 1.28);
      const w = o.plain ? 0 : clamp(rng.bell(0.07) + 0.02, -0.05, 0.18) + 0.10 * (l - 1);
      // Who stands under whom?
      const under = trees.some((t) => t.half > half * 1.5 && Math.hypot(t.p[0] - p[0], t.p[2] - p[2]) < t.half + half * 1.4);
      trees.push({ kind, p, half, turn: rng.range(0, 6.28), size, seed: Math.floor(rng() * 1e6), tint: [l * (1 + w), l, l * (1 - w)], light: under ? 0.35 + 0.3 * rng() : k.bush ? 0.6 : 1 });
      set++;
    }
  }
  return trees;
}

/**
 * From a kilometre on, two trees of three, each a plain body a little wider that comes down to the ground, for no trunk is
 * left to carry it; the farthest ridges make do with one of three.
 */
function farLevels(m, trees, errors) {
  const last = errors.length - 1;
  for (const lod of [last - 1, last]) {
    m.level(lod, errors[lod]);
    trees.forEach((t, i) => {
      if (trees.length > 8 && (lod < last ? i % 3 === 2 : i % 3)) return;
      const k = KINDS[t.kind] ?? NEAR_KINDS[t.kind];
      const wide = t.R * (trees.length > 8 ? (lod < last ? 1.22 : 1.7) : 1);
      const pointed = t.kind === "fir" || k.spire || k.bush;
      const round = lod < last && !pointed;
      crown(m, { c: add(t.p, UP, (round ? 0.22 : 0.10) * t.H), r: [wide, (pointed ? 0.88 : round ? 0.66 : 0.74) * t.H, wide], crest: round ? 0.82 : 1, rings: round ? [47, 101] : [96], sides: round ? 4 : 5, seed: i, yaw: t.turn, pic: k.pics[0], tint: mul(dye(k.tint, t.tint), 1.0), low: 1.1, dark: 0.26, open: 0.9, bump: 0.3 });
    });
  }
}

/** Returns the mesh and where its trees stand: { p, half (width of the crown), H }, metres at size 1. */
export function stand(o, slope = 0) {
  const rng = chance(o.seed * 977 + Math.round(slope * 100));
  const m = new Mesh(slope ? `${o.id}-${Math.round(slope * 100)}` : o.id);
  m.mark = 240;
  if (o.plan) {
    const trees = planted(o, slope, rng);
    for (let lod = 0; lod < 4; lod++) {
      m.level(lod, NEAR_ERRORS[lod]);
      for (const t of trees) Object.assign(t, growTree(m, t, lod));
    }
    const tall = trees.filter((t) => t.kind !== "bush");
    if (tall.length) farLevels(m, tall, NEAR_ERRORS);
    return { mesh: m, trees };
  }
  const kinds = Object.entries(o.mix);
  const sum = kinds.reduce((s, [, w]) => s + w, 0);
  const draw = () => {
    let v = rng() * sum;
    for (const [k, w] of kinds) if ((v -= w) < 0) return k;
    return kinds[0][0];
  };
  // Trees thrown out until none fits any more, the old ones first, the young ones into the gaps that are left; the rim runs
  // in and out, so that two stands grow into each other.
  const trees = [];
  const THROWS = 1100;
  for (let i = 0; i < THROWS; i++) {
    const a = rng.range(0, 6.2832);
    const q = Math.sqrt(rng()) * o.r;
    const rim = o.r * (0.8 + 0.2 * Math.sin(a * 3 + o.seed) + 0.1 * Math.sin(a * 5 + o.seed * 2));
    if (q > rim) continue;
    const p = [Math.cos(a) * q, slope * Math.cos(a) * q, Math.sin(a) * q];
    const kind = draw();
    const age = i / THROWS;
    const size = (age < 0.04 ? rng.range(1.15, 1.5) : age < 0.45 ? rng.range(0.85, 1.15) : rng.range(0.55, 0.85)) * mix(1, 0.88, q / o.r);
    const half = mix(...KINDS[kind].R, 0.5) * size;
    // On a slope there is more ground than the plan shows.
    if (trees.some((t) => Math.hypot((t.p[0] - p[0]) * Math.hypot(1, slope), t.p[2] - p[2]) < (t.half + half) * o.close)) continue;
    // No two crowns of one green: some are fresh and light, some old and dark.
    const l = rng.range(0.70, 1.30);
    const w = clamp(rng.bell(0.08) + 0.02, -0.05, 0.2) + 0.10 * (l - 1);
    trees.push({ kind, p, half, turn: rng.range(0, 6.28), size, seed: Math.floor(rng() * 1e6), tint: o.plain ? [1, 1, 1] : [l * (1 + w), l, l * (1 - w)], light: size > 1.1 || q / o.r > 0.8 ? 1 : 0.35 + 0.5 * rng() });
  }
  if (o.plain) trees.length = Math.min(3, trees.length);
  for (const lod of [0, 1]) {
    m.level(lod, ERRORS[lod]);
    for (const t of trees) Object.assign(t, plantTree(m, t, lod === 1));
  }
  farLevels(m, trees, ERRORS);
  return { mesh: m, trees };
}

/**
 * Growth for rock walls. x runs along the wall, y up, z out of it; the origin lies on the rock. Trees here are the small
 * ones that hold on to cliffs, two or three metres tall.
 */
export const CLINGS = [
  // Ivy and creepers that hang over a lip in tongues of different length.
  { id: "drape-a", seed: 71, wide: 7.5, drop: 8, tongues: 9 },
  { id: "drape-b", seed: 72, wide: 4.0, drop: 13, tongues: 6 },
  { id: "drape-c", seed: 73, wide: 10, drop: 4.5, tongues: 12 },
  // Bushes and leaning pines in a row on a ledge.
  { id: "ledge-a", seed: 81, row: 9, trees: 4, bushes: 8 },
  { id: "ledge-b", seed: 82, row: 5.5, trees: 2, bushes: 6 },
  // Nearer than a hundred metres a pine three metres tall is a toy: only shrubs.
  { id: "ledge-c", seed: 83, row: 6.5, trees: 3, bushes: 7, only: "shrub" },
  // A joint full of green, from step to step.
  { id: "joint-a", seed: 91, tall: 12, trees: 3, bushes: 11 },
  { id: "joint-b", seed: 92, tall: 7, trees: 1, bushes: 8 },
  // For heads and shoulders: a few trees round their own middle, at a third of a wood's size.
  { id: "head-a", seed: 54, r: 6, plan: [["pine", 2, [0.85, 1.2], 0.7], ["shrub", 4, [0.62, 1.05], 0.62], ["bush", 9, [0.9, 1.5], 0.58]] },
  { id: "head-b", seed: 55, r: 5.5, plan: [["pine", 1, [0.8, 1.1], 0.7], ["spire", 1, [0.45, 0.6], 0.8], ["shrub", 4, [0.55, 0.95], 0.62], ["bush", 9, [0.9, 1.5], 0.58]] },
  { id: "head-c", seed: 56, r: 6, plan: [["shrub", 6, [0.55, 1.05], 0.60], ["bush", 11, [0.9, 1.6], 0.56]] },
];
/** They stand nearer than the woods, and are smaller. */
const CLING_ERRORS = [0, 0.045, 0.13, 0.36];

export function cling(o) {
  if (o.plan) return stand(o).mesh;
  const m = new Mesh(o.id);
  m.mark = 240;
  const ivy = materialId("ivy");
  const [strands, mats, sprigs] = [sprays("ivy", "strand"), sprays("ivy", "mat"), sprays("ivy", "sprig")];
  const tone = (r) => {
    const l = r.range(0.8, 1.2);
    return [0.92 * l * r.range(0.94, 1.08), 1.0 * l, 0.56 * l];
  };
  for (let lod = 0; lod < 4; lod++) {
    m.level(lod, CLING_ERRORS[lod]);
    const rng = chance(o.seed * 311);
    if (o.tongues) {
      const n = o.tongues;
      for (let i = 0; i < n; i++) {
        const u = (i + rng.range(0.2, 0.8)) / n - 0.5;
        const long = o.drop * (0.22 + 0.78 * rng() ** 1.5) * (1 - 0.5 * Math.abs(2 * u) ** 3);
        const x = u * o.wide;
        const w = (o.wide / n) * rng.range(0.55, 0.95);
        const c = tone(rng);
        const y0 = rng.range(-0.3, 0.35);
        const seed = Math.floor(rng() * 90);
        const own = chance(seed + 5);
        if (lod === 3 && i % 2) continue;
        const big = lod === 3 ? 1.9 : 1;
        // Its head on the lip, then the tongue, thin and close to the rock.
        shell(m, { c: [x, y0, 0.25], r: [w * 1.05 * big, 0.5 + 0.12 * w, 0.55], rings: lod ? 1 : 2, sides: lod > 1 ? 4 : 5, seed, tint: mul(c, 1.08), low: 1.3, dark: 0.4, bump: 0.4 });
        shell(m, { c: [x + rng.bell(0.15), y0 - long * 0.5, 0.18], r: [w * 0.62 * big, long * 0.54, 0.24], rings: lod > 1 ? 1 : lod ? 2 : 3, sides: lod > 1 ? 4 : 5, seed: seed + 7, tint: c, low: 1, dark: 0.62, bump: 0.6 });
        const k = [Math.round(5 + long * 1.7), Math.round(2 + long * 0.6), 0, 0][lod];
        for (let a = 0; a < k; a++) {
          const t = own();
          const p = [x + own.range(-1, 1) * w * mix(1, 0.6, t), y0 + 0.25 - long * t * 1.05, 0.28 + 0.16 * own()];
          const s = own.pick(t < 0.15 ? mats : own() < 0.6 ? strands : sprigs);
          m.spray(s, p, unit([own.bell(0.3), -1, own.range(0, 0.35)]), unit([1, own.bell(0.3), own.bell(0.4)]), { size: (lod ? 3.4 : 2.1) * own.range(0.8, 1.2), cuts: 2, material: ivy, tint: mul(c, own.range(0.85, 1.25)), normal: (q, f) => unit(add([own.bell(0.25), 0.35, 1], f[2] < 0 ? mul(f, -1) : f, 0.45)), masks: () => [own.range(0.6, 1), 0, 0, 0] });
        }
      }
      continue;
    }
    const spots = [];
    for (let i = 0; i < o.bushes; i++) {
      const t = (i + rng.range(0.1, 0.9)) / o.bushes;
      spots.push(o.row ? [(t - 0.5) * o.row, rng.range(-0.5, 0.2), rng.range(0.1, 0.9)] : [rng.bell(0.55) + 0.7 * Math.sin(t * 5 + o.seed), (t - 0.5) * o.tall, rng.range(0.0, 0.5)]);
    }
    spots.forEach((p, i) => {
      const s = rng.range(0.55, 1.25);
      const c = tone(rng);
      const seed = Math.floor(rng() * 90);
      const own = chance(seed + 9);
      if (lod === 3 && i % 2) return;
      const r = [0.95 * s, 0.62 * s, 0.7 * s].map((v) => v * (lod === 3 ? 1.6 : 1));
      crown(m, { c: add(p, [0, 0.35 * s, 0]), r, yaw: rng.range(0, 3), rings: lod ? [98] : [50, 108], sides: lod > 1 ? 4 : 5, seed, pic: i % 3 ? "broad-c" : "broad-a", tint: mul(dye(c, [0.74, 0.76, 1.1]), 1), low: 1.4, dark: 0.3, bump: 0.36 });
      const k = [7, 3, 0, 0][lod];
      for (let a = 0; a < k; a++) {
        const w = own.range(-1.7, 1.7);
        const e = own.range(-0.3, 0.9);
        const h = Math.sqrt(1 - e * e);
        const d = [Math.sin(w) * h, e, Math.max(-0.2, Math.cos(w) * h)];
        const x = unit(add(add(d, UP, own.range(-0.6, 0.5)), [own.bell(0.2), 0, own.bell(0.2)]));
        const [side, up] = square(x);
        m.spray(own.pick(a % 3 ? sprays("leaves", "spray") : mats), add(add(p, [0, 0.35 * s, 0]), [d[0] * r[0], d[1] * r[1], d[2] * r[2]], 0.8), x, add(up, side, own.bell(0.7)), { size: (lod ? 2.4 : 1.6) * s * own.range(0.8, 1.2), cuts: 2, material: a % 3 ? materialId("leaves") : ivy, tint: mul(c, own.range(0.95, 1.3)), normal: (q, f) => unit(add(add(d, UP, 0.35), (f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) < 0 ? mul(f, -1) : f, 0.3)), masks: () => [clamp(0.55 + 0.4 * e), 0, 0, 0] });
      }
    });
    for (let i = 0; i < o.trees; i++) {
      const t = (i + rng.range(0.25, 0.75)) / o.trees;
      const p = o.row ? [(t - 0.5) * o.row * 0.92, -0.2, rng.range(0.2, 0.7)] : [rng.bell(0.4) + 0.7 * Math.sin(t * 5 + o.seed), (t - 0.45) * o.tall, rng.range(0.2, 0.5)];
      const tree = { kind: o.only ?? (rng() < 0.6 ? "pine" : "shrub"), p, turn: rng.range(0, 6.28), size: rng.range(0.30, 0.46), seed: Math.floor(rng() * 1e6), tint: [1, 1, 1], light: 1, root: 0.8 };
      growTree(m, tree, lod);
    }
  }
  return m;
}
