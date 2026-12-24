// Old cherries in full flower: black, twisted wood and clouds of pale blossom that is thick at the ends of the boughs.
// Built like the pines: one mesh of wood and many placed bough ends shared by all the trees.
import { add, chance, clamp, cross, dot, len, materialId, matrix, Mesh, mix, mul, noise, sprays, square, sub, unit } from "./lib.mjs";
import { along, wander } from "./pine.mjs";

const BLOSSOM = materialId("blossom");
const BARK = materialId("bark_old");
const S = { spray: sprays("blossom", "spray"), ball: sprays("blossom", "ball"), bare: sprays("blossom", "bare") };
const UP = [0, 1, 0];
export const SPRIG_ERRORS = [0, 0.012, 0.036, 0.1, 0.3];
export const SPRIGS = [
  { id: "sprig-a", seed: 1, reach: 0.95 },
  { id: "sprig-b", seed: 2, reach: 0.85 },
  { id: "sprig-c", seed: 3, reach: 1.05 },
  { id: "sprig-d", seed: 4, reach: 0.7 },
  { id: "sprig-e", seed: 5, reach: 0.9, sparse: 0.45 },
];

/** A bough end: foot at the origin, growing along x, side twigs all round it, flowers on everything. */
export function sprig(kind, farOf) {
  const rng = chance(700 + kind.seed);
  const R = kind.reach;
  const lines = [];
  const sites = [];
  const keep = (d) => d;
  const main = wander(rng, [0, 0, 0], [1, 0.1, 0], R, 0.085, (d, t) => add(d, [0, 0.03 - 0.05 * t, 0]), 0.13);
  lines.push({ pts: main, r0: 0.014, r1: 0.0035, order: 0 });
  const n = Math.round(R / 0.065);
  for (let i = 0; i < n; i++) {
    const t = mix(0.12, 0.95, (i + rng.range(-0.3, 0.3)) / n);
    const { p, d } = along(main, t);
    const [side, up] = square(d);
    const a = i * 2.39996 + rng.bell(0.4);
    const o = add(mul(side, Math.cos(a)), up, Math.sin(a) * 0.75 + 0.25);
    const l = R * 0.46 * Math.sin(Math.PI * clamp(0.2 + 0.7 * t)) * rng.range(0.55, 1.2);
    const twig = wander(rng, p, add(mul(d, rng.range(0.4, 1.0)), o), Math.max(0.09, l), 0.065, keep, 0.16);
    lines.push({ pts: twig, r0: 0.0055, r1: 0.0025, order: 1 });
    for (let q = 0.25; q <= 1; q += 0.06 / Math.max(0.12, l)) sites.push({ ...along(twig, q), r: rng() });
    sites.push({ p, d, r: rng() });
  }
  for (let q = 0.3; q <= 1; q += 0.1) sites.push({ ...along(main, q), r: rng() });
  const live = sites.filter((s) => s.r >= (kind.sparse ?? 0.04));

  const wood = new Mesh(`${kind.id} wood`);
  const bark = { material: BARK, repeat: 0.16, tint: () => [0.42, 0.38, 0.38], masks: (_, p) => [0.55, 0, 0, clamp(len(p) / R) ** 1.4] };
  for (const [lod, least, sides] of [[0, 0, 4], [1, 0.005, 3], [2, 0.01, 3]]) {
    wood.level(lod, [0, 0.006, 0.02][lod]);
    for (const l of lines) if (l.r0 > least) wood.tube(lod ? l.pts.filter((_, i) => i % (lod + 1) === 0 || i === l.pts.length - 1) : l.pts, (t) => mix(l.r0, l.r1, t), sides, bark);
  }
  wood.level(3, 0.06);
  wood.tri(0, 1, 2);

  const leaves = new Mesh(kind.id);
  const mid = [R * 0.55, -0.08, 0];
  const soft = (p, face, j) => {
    const o = unit(add(sub(p, mid), UP, 0.12));
    return unit(add(add(o, dot(face, o) < 0 ? mul(face, -1) : face, 0.35), j, 0.15));
  };
  const masks = (p, t) => [clamp(mix(0.72, 1, clamp(len(sub(p, mid)) / (R * 0.55)))), 0, 0, clamp(len(p) / R) ** 1.4 * mix(0.8, 1, t)];
  const tint = () => {
    const l = rng.range(0.88, 1.08);
    const pink = rng.range(-0.05, 0.03);
    return [l, l * (1 + pink), l * (1 + pink * 0.6)];
  };
  const put = (s, list, size, cuts, spread = 0.5) => {
    const x = unit(add(s.d, [rng.bell(spread), rng.bell(spread) + 0.15, rng.bell(spread)]));
    const [side, up] = square(x);
    const a = rng.range(0, 6.28);
    const c = tint();
    const j = [rng.bell(1), rng.bell(1), rng.bell(1)];
    leaves.spray(rng.pick(list), add(s.p, x, -0.05 * size), x, add(mul(side, Math.cos(a)), up, Math.sin(a)), { size, cuts, curl: rng.range(-0.25, 0.25), material: BLOSSOM, normal: (p, f) => soft(p, f, j), masks, tint: c });
  };
  leaves.level(0, 0);
  for (const s of live) {
    put(s, S.spray, rng.range(0.6, 0.86), 3);
    if (rng() < 0.7) put(s, S.ball, rng.range(0.8, 1.15), 2, 1);
  }
  sites.filter((s) => !live.includes(s)).forEach((s, i) => i % 3 || put(s, S.bare, rng.range(0.6, 1), 2));
  leaves.level(1, SPRIG_ERRORS[1]);
  live.forEach((s, i) => i % 5 < 3 && put(s, S.spray, rng.range(0.85, 1.1), 3));
  leaves.level(2, SPRIG_ERRORS[2]);
  live.forEach((s, i) => i % 4 === 0 && put(s, S.spray, rng.range(1.25, 1.55), 2));
  leaves.level(3, SPRIG_ERRORS[3]);
  const far = farOf?.("blossom", kind.id);
  if (far) {
    const board = (pic, o, x, y) => leaves.board(pic, o, x, y, BLOSSOM, (p) => soft(p, cross(x, y), [0, 0, 0]), (p, b) => [0.75 + 0.25 * b, 0, 0, clamp(len(p) / R)]);
    board(far.side, [0, 0, 0], [1, 0, 0], UP);
    board(far.front, [R * 0.5, 0, 0], [0, 0, 1], UP);
    board(far.top, [0, 0, 0], [1, 0, 0], [0, 0, -1]);
    leaves.level(4, SPRIG_ERRORS[4]);
    board(far.side, [0, 0, 0], unit([0.8, 0, 0.6]), UP);
    board(far.top, [0, 0, 0], [1, 0, 0], [0, 0, -1]);
  } else leaves.tri(0, 1, 2);
  return { kind, wood, leaves };
}

/** o: { seed, height, spread, girth, stems (great limbs), lean } */
export function cherry(o) {
  const rng = chance(o.seed);
  const H = o.height;
  const lines = [];
  const ends = [];
  const taken = [];
  const hang = (p, d, size) => {
    if (taken.some((q) => len(sub(q, p)) < (o.air ?? 0.3) * size)) return false;
    taken.push(p);
    const x = unit([d[0], clamp(d[1], -0.35, 0.8), d[2]]);
    const [z0, y0] = square(x);
    ends.push({ kind: rng() < 0.1 ? "sprig-e" : rng.pick(SPRIGS.slice(0, 4)).id, x, y: unit(add(y0, z0, rng.bell(0.4))), p, size });
    return true;
  };
  // Old plums and cherries grow in zigzags: every step takes a new direction, and the wood is wrung like a cloth.
  const limb = (at, dir, length, r0, order) => {
    const out = unit([dir[0], 0, dir[2]]);
    const pts = wander(rng, at, dir, length, order > 1 ? 0.13 : 0.2, (d, t, p) => {
      // The crown is a broad dome: limbs climb while they are inside it and hang over at its rim.
      const q = Math.min(1, Math.hypot(p[0], p[2]) / (o.spread * 1.15));
      const hold = clamp((H * (0.5 + (o.lift ?? 0) + (0.5 - (o.lift ?? 0)) * Math.sqrt(1 - q * q)) - p[1]) * 0.5, -0.5, 0.75);
      return unit(add([d[0], mix(d[1], hold, 0.24), d[2]], out, 0.08));
    }, order > 1 ? 0.2 : 0.17);
    const line = { pts, order, end: 0.012, sides: r0 > 0.1 ? 13 : r0 > 0.05 ? 9 : r0 > 0.025 ? 6 : 5, rough: order ? 0.16 : 0.24 };
    line.r = (t) => mix(r0, line.end, Math.pow(t, 0.7)) * (1 + 0.4 * Math.exp((-t * length) / (r0 * 2.5)));
    lines.push(line);
    const e = along(pts, 1);
    if (!hang(e.p, e.d, rng.range(0.85, 1.1))) line.end = 0.004;
    if (order >= 3 || length < 0.5) return;
    const n = order === 0 ? 4 : Math.max(2, Math.round(length / 0.5));
    for (let i = 0; i < n; i++) {
      const t = mix(order ? 0.22 : 0.4, 0.96, (i + rng.range(0, 0.7)) / n);
      const q = along(pts, t);
      const [side, up] = square(q.d);
      const a = i * 2.39996 + rng.bell(0.5);
      const d = unit(add(add(mul(q.d, rng.range(0.5, 1.1)), side, Math.cos(a)), up, Math.sin(a) * 0.7 + 0.15));
      limb(q.p, d, length * mix(0.66, 0.4, t) * rng.range(0.75, 1.2), line.r(t) * mix(0.62, 0.5, t), order + 1);
    }
    if (order) for (let t = 0.35; t < 0.95; t += 0.36 / length) {
      const q = along(pts, t);
      hang(q.p, add(q.d, [rng.bell(0.8), rng.range(0, 0.9), rng.bell(0.8)]), rng.range(0.7, 0.95));
    }
  };
  const r = o.girth;
  const bole = wander(rng, [0, -0.4, 0], [Math.sin(o.lean), Math.cos(o.lean), 0.05], H * (o.bole ?? 0.24) + 0.4, 0.16, (d) => d, 0.14);
  lines.push({ pts: bole, r: (t) => r * (1 - 0.22 * t + 0.6 * Math.exp((-t * H * (o.bole ?? 0.24)) / 0.3)), sides: 18, rough: 0.3, wrung: 1 });
  const top = along(bole, 1);
  let az = rng.range(0, 6.28);
  for (let i = 0; i < o.stems; i++) {
    az += 6.283 / o.stems + rng.bell(0.3);
    limb(add(top.p, top.d, -0.1 - 0.12 * i), unit(add([Math.cos(az), rng.range(0.7, 1.7), Math.sin(az)], top.d, 0.3)), o.spread * rng.range(0.8, 1.12), r * rng.range(0.5, 0.68), 0);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + rng.bell(0.25);
    const l = rng.range(0.6, 1.4);
    const pts = wander(rng, [Math.cos(a) * r * 0.4, r * 0.7, Math.sin(a) * r * 0.4], [Math.cos(a), -0.3, Math.sin(a)], l, 0.1, (d, t, p) => unit([d[0], mix(d[1], clamp((0.03 - 0.16 * t * l - p[1]) * 3, -1, 0.7), 0.5), d[2]]), 0.16);
    const r1 = r * rng.range(0.28, 0.45);
    lines.push({ pts, r: (t) => mix(r1, 0.014, Math.pow(t, 0.7)), sides: 8, rough: 0.2, root: 1 });
  }
  const wood = new Mesh(o.id).level(0);
  for (const l of lines)
    wood.tube(l.pts, l.r, l.sides, {
      material: BARK,
      repeat: l.r(0.3) > 0.1 ? 0.7 : l.r(0.3) > 0.03 ? 0.45 : 0.25,
      rough: l.rough,
      tint: (_, p) => mul([0.5, 0.45, 0.44], 0.85 + 0.25 * noise(p[0] * 2.1, p[1] * 2.1, p[2] * 2.1)),
      masks: (t, p, n) => [clamp(mix(1, 0.62, clamp((p[1] / H - 0.25) * 2.5))) * (n[1] < -0.4 ? 0.75 : 1), 0, l.root || p[1] < 0.7 ? 0.5 : n[1] > 0.55 ? 0.4 : 0, 0],
    });
  return {
    name: o.id,
    wood,
    /** The great limbs, for what hangs in them. */
    limbs: lines.filter((l) => l.order !== undefined && l.order < 2).map((l) => l.pts),
    fans: ends.map((f) => {
      const c = add(f.p, f.x, 0.5 * f.size);
      const l = mix(0.78, 1.04, clamp((c[1] / H - 0.3) * 1.6)) * rng.range(0.95, 1.05);
      // Petals pass most of the light on. Only some of the ends cast a shadow, so the sun gets into the crown and it glows.
      return { kind: f.kind, matrix: matrix(f.x, f.y, cross(f.x, f.y), f.size, f.p), tint: [l, l * rng.range(0.96, 1.02), l], phase: rng.range(0, 6.28), clear: rng() < 0.68 };
    }),
  };
}
export const CHERRIES = [
  { id: "cherry-old", seed: 503, height: 9.4, spread: 4.9, girth: 0.42, stems: 5, lean: 0.28 },
  // At the moon gate: a tall bole, its limbs held apart, so that one sees the wood and the lanterns in it.
  { id: "cherry-gate", seed: 511, height: 8.2, spread: 4.0, girth: 0.36, stems: 4, lean: 0.3, bole: 0.34, lift: 0.16, air: 0.52 },
  { id: "cherry-small", seed: 502, height: 5.6, spread: 2.7, girth: 0.18, stems: 4, lean: 0.4 },
];
