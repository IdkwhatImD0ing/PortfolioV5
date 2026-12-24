// What grows at the nine later stops and nowhere in the first stretch: the gold crown of the old ginkgo, ancient
// cypresses, bamboo, vines that hang down whole cliffs, potted trees, and light trees for the peaks far off.
// Every kind gives a list of meshes that are set out together.
import { add, chance, clamp, cross, dot, len, materialId, matrix, Mesh, mix, mul, noise, sprays, square, sub, unit } from "./lib.mjs";
import { carpet, climbing, FAR_TREES, farTree, flame, hanging } from "./crowns.mjs";
import { along, wander } from "./pine.mjs";

const UP = [0, 1, 0];
const toneOf = (rng, spread = 0.14, warmth = 0.05) => {
  const l = 1 + rng.range(-spread, spread);
  const w = rng.bell(warmth);
  return [l * (1 + w), l, l * (1 - w * 1.2)];
};
/** Fibonacci points on a ball, so that no two leaves of a crown sit on each other. */
const onBall = (i, n) => {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
};

/**
 * What one bough end of the old ginkgo carries: some hundred single leaves as wide as a hand, loose enough that the sky
 * and the twigs show between them. The leaves are the scattered petals of the blossom sheet, a few to a card.
 * r: its half width, half height; n: cards at full detail.
 */
function leafCloud(id, seed, { r: [rx, ry], n, tint }) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("blossom");
  // The dense middle of the sheet's scatter, cut into sixteen squares less the corners.
  const [sheet] = sprays("blossom", "litter");
  const [a0, a1] = [sheet.cuts[2][0][0], sheet.cuts[2].at(-1)[0]];
  const step = (a1 - a0) / 4;
  const low = Math.min(...sheet.cuts[2].map((c) => c[1]));
  const tiles = [];
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) if ((i % 3 || k % 3)) {
    // Each card turns round its own middle.
    const [x, y] = [a0 + (i + 0.5) * step, low + (k + 0.5) * step];
    const [[c, , e], [, d, f]] = sheet.matrix;
    tiles.push({ axis: "x", matrix: [[c, 0, c * x + e], [0, d, d * y + f]], cuts: { 3: [-0.5, 0, 0.5].map((t) => [t * step, -step / 2, step / 2]), 2: [-0.5, 0.5].map((t) => [t * step, -step / 2, step / 2]) } });
  }
  const bare = sprays("shrub", "bare");
  const twig = materialId("shrub");
  const spots = Array.from({ length: n }, (_, i) => {
    const d = onBall(i, n);
    const out = rng.range(0.35, 1.12);
    return { d, p: mul([d[0] * rx, d[1] * ry, d[2] * rx], out * (1 + 0.5 * noise(d[0] * 1.9 + seed, d[1] * 1.9, d[2] * 1.9))), out, a: rng.range(0, 6.28), j: [rng.bell(1), rng.bell(1), rng.bell(1)], tile: rng.pick(tiles), t: tint(rng, d), g: rng.range(0.8, 1.15) };
  });
  [[0, 1, 10.4, 3], [0.05, 0.66, 12.4, 2], [0.11, 0.42, 15.2, 2], [0.25, 0.24, 20, 2]].forEach(([error, share, size, cuts], lod) => {
    m.level(lod, error);
    spots.forEach((o, i) => {
      if ((i * 0.618034) % 1 >= share) return;
      // They hang from their stalks and look every way.
      const x = unit(add(add(o.d, UP, -0.35), o.j, 0.75));
      const [side, up] = square(x);
      m.spray(o.tile, o.p, x, add(mul(side, Math.cos(o.a)), up, Math.sin(o.a)), {
        size: size * o.g, cuts, curl: 0.5, material: mat, tint: o.t,
        normal: (q, f) => unit(add(add(unit([q[0] / rx, q[1] / ry + 0.3, q[2] / rx]), dot(f, o.d) < 0 ? mul(f, -1) : f, 0.55), o.j, 0.1)),
        masks: (q) => [mix(0.45, 1, clamp(0.5 + (q[1] / ry) * 0.5)) * mix(0.6, 1, clamp((o.out - 0.35) * 1.8)), 0, 0, 0.55],
      });
    });
    if (lod < 3) for (let k = 0; k < 4 - lod; k++) {
      const a = k * 2.39996 + seed;
      const x = unit([Math.cos(a), 0.25 + 0.3 * Math.sin(k * 5), Math.sin(a)]);
      const [side, up] = square(x);
      m.spray(bare[k % bare.length], mul(x, -0.12), x, k % 2 ? side : up, { size: rx * 4.6, cuts: 2, curl: 0.1, material: twig, tint: [0.62, 0.52, 0.42], normal: (q, f) => unit(add(f, UP, 0.8)), masks: () => [0.7, 0, 0, 0.4] });
    }
  });
  return m;
}

/** A handful of such trees on one foot, for heads and shelves so far off that one placing has to cover some metres. */
function stand(id, seed, n, r) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const pool = ["peak-a", "peak-b", "peak-d", "peak-e", "peak-f", "peak-g", "peak-h", "peak-round-a", "peak-round-b", "peak-scrub", "peak-scrub"].map(farTree);
  const trees = Array.from({ length: n }, (_, i) => {
    const a = i * 2.39996 + rng.bell(0.4);
    const q = r * Math.sqrt((i + 0.25) / n);
    const s = rng.range(0.24, 0.48);
    const t = rng.range(0, 6.28);
    const l = rng.range(0.78, 1.14);
    return { k: rng.pick(pool), at: matrix([Math.cos(t), 0, Math.sin(t)], UP, [-Math.sin(t), 0, Math.cos(t)], s, [Math.cos(a) * q, -0.3, Math.sin(a) * q]), tint: [l * rng.range(0.95, 1.1), l, l * rng.range(0.88, 1)] };
  });
  [[0, 1], [0.075, 2]].forEach(([error, level], lod) => {
    m.level(lod, error);
    for (const t of trees) m.copy(t.k, level, t.at, { tint: t.tint });
  });
  return m;
}

/**
 * What fills a joint or a shelf of a far cliff: small trees and scrub one above the other, or side by side, growing out
 * of the wall z = 0 towards +z. half: how far they spread to both sides; drop: how far down.
 */
function fringe(id, seed, n, half, drop) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const pool = ["peak-g", "peak-d", "peak-round-b", "peak-scrub", "peak-scrub", "peak-round-a", "peak-h"].map(farTree);
  const trees = Array.from({ length: n }, (_, i) => {
    const t = (i + rng.range(0.1, 0.9)) / n;
    const s = (0.15 + 0.26 * rng() ** 1.6) * (drop > 2 ? mix(1.15, 0.8, t) : 1);
    const a = Math.PI / 2 + rng.bell(0.5);
    const l = rng.range(0.78, 1.16);
    const at = drop > 2 ? [rng.range(-half, half) * (1 - 0.5 * t), -t * drop, -0.35] : [mix(-half, half, t), rng.range(-0.7, 0.3), -0.3];
    return { k: rng.pick(pool), at: matrix([-Math.cos(a), 0, Math.sin(a)], UP, [-Math.sin(a), 0, -Math.cos(a)], s, at), tint: [l * rng.range(0.95, 1.1), l, l * rng.range(0.88, 1)] };
  });
  [[0, 1], [0.075, 2]].forEach(([error, level], lod) => {
    m.level(lod, error);
    for (const t of trees) m.copy(t.k, level, t.at, { tint: t.tint });
  });
  return m;
}

/**
 * An ancient cypress: a wrung, deeply furrowed bole with a hollow or two and a strip of dead grey wood, short limbs,
 * and a dense dark crown like a flame, its skin broken by bays. Gives { wood, ends: [{ id, matrix, tint }] }.
 * first: where the crown begins (share of the height); wide: its half width; broken: how deep the bays go;
 * split: a second top beside the first.
 */
export function cypress({ id, seed, height: H, girth: R, first, wide, lean = 0.05, dead = 5, broken = 0.5, split = 0 }) {
  const rng = chance(seed);
  const wood = new Mesh(id).level(0);
  const ends = [];
  const kink = Array.from({ length: 7 }, () => [rng.bell(0.15), 0, rng.bell(0.15)]);
  const bole = wander(rng, [0, -0.5, 0], [Math.sin(lean), 1, 0.02], H * 0.96 + 0.5, 0.36, (d, t) => unit(add(add(mul(d, 0.75), UP, 0.3), kink[Math.floor(t * 6.99)], 0.3)), 0.03);
  const thick = (t) => R * (Math.pow(1 - t * 0.9, 0.85) + 0.95 * Math.exp((-t * H) / 0.6));
  // The strands an old bole is wrung from wind round it on the way up; between them lie furrows as deep as a hand.
  const turn = rng.sign() * rng.range(0.55, 1.0);
  const deep = [rng.range(0, 6.28), rng.range(0, 6.28)];
  const furrow = (t, a) => {
    const w = a + turn * 6.283 * t + 0.5 * noise(t * 7, seed, 1.5);
    const cord = 1 - Math.abs(Math.sin(w * 2.5 + 0.6 * Math.sin(w * 2 + seed)));
    const fine = 1 - Math.abs(Math.sin(w * 6.5 + 2.2 * noise(t * 16, 4.4, seed)));
    // Two long hollows low down.
    const hollow = Math.exp(-((Math.cos(w - deep[0]) - 1) ** 2) / 0.012) + 0.7 * Math.exp(-((Math.cos(w - deep[1]) - 1) ** 2) / 0.008);
    return 1.12 - 0.34 * cord ** 1.7 - 0.13 * fine ** 2 - 0.22 * hollow * clamp(1.4 - t * 3);
  };
  const bleached = rng.range(0, 6.28);
  const bark = (thin) => ({
    material: materialId("bark_old"), repeat: thin ? 0.4 : 0.7, rough: thin ? 0.14 : 0.1,
    ...(thin ? {} : { flute: furrow }),
    tint: (t, p, a = 0) => {
      const k = thin ? 1 : clamp((furrow(t, a) - 0.72) / 0.4);
      const grey = thin ? 0 : clamp(Math.cos(a + turn * 6.283 * t - bleached) * 6 - 4.6) * clamp(noise(p[1] * 0.6, seed, 3.3) + 0.7);
      return mul(mix([1.02, 0.90, 0.80], [1.5, 1.46, 1.4], grey), mix(0.42, 1.12, k) * (0.88 + 0.24 * noise(p[0] * 2.3, p[1] * 0.7, p[2] * 2.3)));
    },
    masks: (t, p, n, a = 0) => [clamp(mix(1, 0.5, clamp((p[1] / H - first - 0.06) * 5))) * (n[1] < -0.4 ? 0.7 : 1) * (thin ? 1 : mix(0.45, 1, clamp((furrow(t, a) - 0.72) / 0.36))), 0, p[1] < 1.4 ? 0.6 * clamp(1.5 - p[1]) : 0, 0],
  });
  wood.tube(bole, thick, 34, bark(false));
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * 6.283 + rng.bell(0.25);
    const l = R * rng.range(2.2, 4.4);
    const pts = wander(rng, [Math.cos(a) * R * 0.5, R * 0.9, Math.sin(a) * R * 0.5], [Math.cos(a), -0.4, Math.sin(a)], l, 0.16, (d, t, p) => unit([d[0], mix(d[1], clamp((0.03 - 0.2 * t * l - p[1]) * 3, -1, 0.7), 0.5), d[2]]), 0.15);
    const r = R * rng.range(0.32, 0.55);
    wood.tube(pts, (t) => mix(r, 0.03, Math.pow(t, 0.7)), 7, { ...bark(true), rough: 0.24, repeat: 0.7 });
  }
  const flameAt = (p, out, size, light, lift) => {
    const a = rng.range(0, 6.28);
    const y = unit(add(UP, out, lift));
    const [x0] = square(y, [Math.cos(a), 0, Math.sin(a)]);
    ends.push({ id: rng.pick(["cyp-a", "cyp-b", "cyp-c", "cyp-a"]), matrix: matrix(x0, y, cross(x0, y), size, p), tint: mul(toneOf(rng, 0.12, 0.05), light), phase: rng.range(0, 6) });
  };
  // The crown's skin, from below to the tip.
  // It is no cone: old crowns have waists where a storey of limbs was lost.
  const waist = (u) => 1 + 0.42 * broken * noise(u * 5.5 + seed, 0.7, seed * 0.3);
  const skin = (u) => waist(u) * wide * (u < 0.22 ? mix(0.42, 1, Math.sin((u / 0.22) * 1.571)) : Math.max(0.16, 1 - ((u - 0.22) / 0.84) ** 1.9));
  const crown = (from, to, base, share) => {
    const h = (to - from) * H;
    const n = Math.round(h * 6.2 * share);
    let az = rng.range(0, 6.28);
    for (let i = 0; i < n; i++) {
      const u = (i + rng.range(0, 0.7)) / n;
      az += 2.39996 + rng.bell(0.3);
      const out = [Math.cos(az), 0, Math.sin(az)];
      // Bays: whole limbs have died back, and one looks into the crown there.
      const bay = noise(out[0] * 1.5 + seed, u * 4.2, out[2] * 1.5);
      if (bay < -0.46 + 0.46 * broken && u < 0.93 && u > 0.04) continue;
      const q = skin(u) * (1 + 0.42 * broken * bay) * share ** 0.5 * (i % 4 === 0 ? 0.45 : 0.86);
      const foot = base(mix(from, to * 0.96, u));
      // Below, some limbs reach further down than others, so that the crown has no hem.
      if (u < 0.12 && noise(out[0] * 1.2, seed + 7, out[2] * 1.2) > 0.15) continue;
      const s = rng.range(0.72, 1.28) * mix(1.06, 0.72, u ** 1.5);
      const p = add(add(foot, out, Math.max(0.05, q - 0.3 * s)), UP, -0.35 * s + rng.bell(0.12));
      flameAt(p, out, s, mix(0.78, 1.08, clamp(q / wide)) * mix(0.84, 1.1, u), mix(0.42, 0.08, u) * (i % 4 ? 1 : 0.3));
      if (i % 2 === 0) {
        const l = [add(foot, UP, -0.35), mix(foot, p, 0.5), add(p, UP, 0.35)];
        const r = 0.025 + 0.03 * q;
        wood.tube(wander(rng, l[0], unit(sub(l[2], l[0])), len(sub(l[2], l[0])), 0.3, (d) => d, 0.09), (k) => mix(r, 0.014, k), 6, bark(true));
      }
    }
    flameAt(add(base(to * 0.985), UP, -0.5), UP, 0.8, 1.1, 0);
  };
  const stem = (t) => along(bole, t).p;
  crown(first, 0.99, stem, 1);
  if (split) {
    // A second top stands beside the first, shorter.
    const fork = along(bole, split).p;
    const a = rng.range(0, 6.28);
    const arm = wander(rng, fork, [Math.cos(a) * 0.9, 1, Math.sin(a) * 0.9], H * (0.86 - split), 0.3, (d, t) => unit(add(d, UP, 0.22 * t + 0.05)), 0.05);
    wood.tube(arm, (t) => thick(split) * 0.62 * (1 - 0.85 * t) + 0.02, 14, { ...bark(true), rough: 0.26, repeat: 0.7 });
    crown(0, H * (0.86 - split) / H, (t) => along(arm, clamp(t / (0.86 - split))).p, 0.5);
  }
  // Dead spars, grey as bone, below the crown and out of its bays.
  for (let i = 0; i < dead; i++) {
    const { p } = along(bole, rng.range(first * 0.6, 0.8));
    const a = rng.range(0, 6.28);
    const l = rng.range(1.0, 2.0) * wide * 0.62;
    const pts = wander(rng, p, [Math.cos(a), rng.range(0.1, 0.8), Math.sin(a)], l, 0.2, (d) => unit(add(d, UP, 0.07)), 0.2);
    wood.tube(pts, (q) => mix(0.055, 0.007, q), 5, { ...bark(true), tint: () => [1.35, 1.32, 1.26], cap: true });
    const q = along(pts, 0.55);
    wood.tube(wander(rng, q.p, [q.d[0] + rng.bell(0.7), 0.5, q.d[2] + rng.bell(0.7)], l * 0.4, 0.15, (d) => d, 0.2), (k) => mix(0.022, 0.005, k), 4, { ...bark(true), tint: () => [1.35, 1.32, 1.26] });
  }
  return { wood, ends };
}
export const CYPRESSES = [
  { id: "cypress-a", seed: 811, height: 15.5, girth: 0.52, first: 0.31, wide: 2.1, broken: 0.8 },
  { id: "cypress-b", seed: 812, height: 12.6, girth: 0.66, first: 0.36, wide: 2.4, lean: 0.12, dead: 8, broken: 1.05, split: 0.42 },
  { id: "cypress-c", seed: 813, height: 17.0, girth: 0.46, first: 0.29, wide: 1.85, lean: 0.02, broken: 0.65 },
];

/** Bamboo: a few culms out of one root, bare below, plumed above and hanging over at the top. */
function bamboo(id, seed, { n = 7, r = 0.85, height = [6.5, 9.2] } = {}) {
  const rng = chance(seed);
  const culms = new Mesh(`${id} culms`).level(0);
  const leaves = new Mesh(id);
  const list = sprays("leaves", "bamboo");
  const mat = materialId("leaves");
  const nodes = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rng.bell(0.4);
    const q = r * Math.sqrt((i + 0.4) / n);
    const H = rng.range(...height);
    const out = [Math.cos(a), 0, Math.sin(a)];
    const pts = wander(rng, [out[0] * q, -0.2, out[2] * q], [out[0] * 0.05, 1, out[2] * 0.05], H, 0.62, (d, t) => unit(add(add(d, out, 0.012 + 0.16 * t ** 3), UP, -0.05 * t ** 3)), 0.012);
    const old = rng() < 0.22;
    const c = old ? [1.05, 0.95, 0.55] : [0.50 * rng.range(0.9, 1.1), 0.74, 0.34];
    culms.tube(pts, (t) => 0.047 * (1 - 0.82 * t ** 1.4), 6, { material: materialId("bamboo"), repeat: 0.3, tint: () => c, masks: (t) => [mix(0.75, 0.6, t), 0, 0, (t * t) * 0.85] });
    for (let t = 0.32; t < 0.995; t += rng.range(0.035, 0.055)) nodes.push({ ...along(pts, t), t, H, a: rng.range(0, 6.28) });
  }
  [[0, 1, 1, 3], [0.016, 0.6, 1.3, 2], [0.05, 0.3, 1.9, 2], [0.14, 0.13, 2.9, 2]].forEach(([error, share, grow, cuts], lod) => {
    leaves.level(lod, error);
    nodes.forEach((o, i) => {
      if ((i * 0.618034) % 1 > share) return;
      for (let k = 0; k < (lod ? 2 : 3); k++) {
        const a = o.a + k * 2.2;
        const l = 0.7 * Math.sin(Math.PI * clamp(0.12 + 0.86 * (1 - o.t))) + 0.16;
        const at = add(o.p, [Math.cos(a) * l * rng.range(0.3, 1), rng.range(-0.1, 0.25), Math.sin(a) * l * rng.range(0.3, 1)]);
        const x = unit([Math.cos(a) + rng.bell(0.3), rng.range(-0.75, 0.15), Math.sin(a) + rng.bell(0.3)]);
        const [side, up] = square(x);
        const b = rng.bell(0.6);
        const g = rng.range(1.5, 2.3) * grow;
        const y = add(mul(up, Math.cos(b)), side, Math.sin(b));
        leaves.spray(rng.pick(list), at, x, y, {
          size: g, cuts, curl: -0.2, material: mat, tint: mul([1.12, 1.15, 0.85], rng.range(0.82, 1.18)),
          normal: (q, f) => unit(add(add([Math.cos(a) * 0.7, 0.6, Math.sin(a) * 0.7], f[1] < 0 ? mul(f, -1) : f, 0.5), [rng.bell(1), rng.bell(1), rng.bell(1)], 0.1)),
          masks: (q, t) => [mix(0.5, 1, clamp(o.t * 0.8 + 0.3 * t)), 0, 0, clamp(o.t * o.t * 0.85 + 0.12 * t)],
        });
      }
    });
  });
  return [leaves.leaves(), culms.wood({ wind: true, slack: 0.006 })];
}

/** A glazed jar with earth in it, for a tree at a wall. */
function pot(id) {
  const m = new Mesh(id).level(0);
  const line = [[0.24, 0], [0.33, 0.05], [0.43, 0.24], [0.45, 0.42], [0.40, 0.56], [0.44, 0.62], [0.44, 0.66], [0.37, 0.66], [0.36, 0.56]];
  const ring = (r, y, n, mat, tint) => Array.from({ length: 21 }, (_, j) => {
    const a = (j / 20) * 6.28318;
    return m.vertex([Math.cos(a) * r, y, Math.sin(a) * r], unit([Math.cos(a) * n[0], n[1], Math.sin(a) * n[0]]), [j / 5, y * 2], mat, [y > 0.6 ? 1 : 0.8, 0.3, 0, 0], tint);
  });
  const rows = line.map(([r, y], i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    return ring(r, y, [b[1] - a[1], a[0] - b[0]], materialId("tile_glaze"), [0.7, 0.8, 0.85]);
  });
  rows.push(ring(0.36, 0.57, [0, 1], materialId("soil"), [1, 1, 1]), ring(0.01, 0.6, [0, 1], materialId("soil"), [1, 1, 1]));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 20; j++) {
    m.tri(rows[i][j], rows[i + 1][j], rows[i][j + 1]);
    m.tri(rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]);
  }
  return m;
}

/** A paper lantern on a cord, for the boughs of a cherry. It hangs from the origin. */
function lantern(id) {
  const m = new Mesh(id).level(0);
  const [paper, wood] = [materialId("paper_lit"), materialId("timber_dark")];
  const rows = [[0.012, 0, wood], [0.012, -0.16, wood], [0.10, -0.165, wood], [0.11, -0.2, wood], [0.13, -0.205, paper], [0.2, -0.28, paper], [0.225, -0.38, paper], [0.2, -0.48, paper], [0.13, -0.55, paper], [0.11, -0.555, wood], [0.10, -0.59, wood], [0.006, -0.6, wood], [0.012, -0.86, wood]].map(([r, y, mat], i, all) => {
    const [a, b] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]];
    return Array.from({ length: 13 }, (_, j) => {
      const q = (j / 12) * 6.28318;
      const n = unit([Math.cos(q) * (a[1] - b[1]), b[0] - a[0], Math.sin(q) * (a[1] - b[1])]);
      return m.vertex([Math.cos(q) * r, y, Math.sin(q) * r], n, [(j / 12) * 1.4, y], mat, [1, 0, 0, 0.12], mat === wood ? [1, 1, 1] : undefined);
    });
  });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < 12; j++) {
    m.tri(rows[i][j], rows[i][j + 1], rows[i + 1][j]);
    m.tri(rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
  }
  return m;
}

const gold = (rng, d) => {
  // Clear yellow outside, some still green at the heart, some nearly orange.
  const r = rng();
  const l = rng.range(0.84, 1.16);
  return mul(r < 0.14 ? [1.0, 1.12, 0.10] : r > 0.84 ? [1.42, 0.92, 0.05] : [1.36, 1.10, 0.06], l * mix(0.86, 1.06, clamp(d[1] + 0.6)));
};

/** id -> the meshes that are set out together. */
export const KINDS = {
  "gold-a": () => [leafCloud("gold-a", 821, { r: [1.0, 0.62], n: 13, tint: gold }).leaves()],
  "gold-b": () => [leafCloud("gold-b", 822, { r: [0.85, 0.8], n: 12, tint: gold }).leaves()],
  "gold-c": () => [leafCloud("gold-c", 823, { r: [1.15, 0.5], n: 13, tint: gold }).leaves()],
  "cyp-a": () => [flame("cyp-a", 831).leaves()],
  "cyp-b": () => [flame("cyp-b", 832, { r: 0.5, h: 1.95, n: 135 }).leaves()],
  "cyp-c": () => [flame("cyp-c", 833, { r: 0.74, h: 1.45, n: 150 }).leaves()],
  "bamboo-tall-a": () => bamboo("bamboo-tall-a", 841),
  "bamboo-tall-b": () => bamboo("bamboo-tall-b", 842, { n: 5, r: 0.6, height: [4.6, 7.6] }),
  "vine-a": () => [hanging("vine-a", 851, { width: 3.2, drop: 5.4, strands: 26, head: 5 }).leaves()],
  "vine-b": () => [hanging("vine-b", 852, { width: 1.1, drop: 7.6, strands: 12, head: 2 }).leaves()],
  "vine-c": () => [hanging("vine-c", 853, { width: 4.2, drop: 2.4, strands: 28, head: 6 }).leaves()],
  "vine-d": () => [hanging("vine-d", 854, { width: 3.4, drop: 4.2, strands: 23, fall: 2.3, head: 5 }).leaves()],
  "climb-a": () => [climbing("climb-a", 855).leaves()],
  "climb-b": () => [climbing("climb-b", 856, { tall: 2.4, stems: 5, spread: 0.9 }).leaves()],
  "carpet-a": () => [carpet("carpet-a", 857).leaves()],
  "carpet-b": () => [carpet("carpet-b", 858).leaves()],
  "stand-a": () => [stand("stand-a", 861, 5, 1.9).leaves()],
  "stand-b": () => [stand("stand-b", 862, 7, 2.5).leaves()],
  "stand-c": () => [stand("stand-c", 863, 4, 1.6).leaves()],
  "fringe-a": () => [fringe("fringe-a", 871, 7, 1.3, 8.5).leaves()],
  "fringe-b": () => [fringe("fringe-b", 872, 5, 1.0, 5.5).leaves()],
  "shelf-a": () => [fringe("shelf-a", 873, 6, 3.0, 1).leaves()],
  "shelf-b": () => [fringe("shelf-b", 874, 4, 1.8, 1).leaves()],
  "paper-lantern": () => [lantern("paper-lantern").wood({ levels: 2, wind: true })],
  pot: () => [pot("pot").wood({ levels: 4 })],
  ...Object.fromEntries(FAR_TREES.map((id) => [id, () => [farTree(id).leaves()]])),
};
