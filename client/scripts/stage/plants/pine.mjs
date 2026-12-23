// Huangshan pines (Pinus hwangshanensis). A tree is one mesh of wood (roots, trunk, boughs) and many placed fans:
// flat, forked bough ends that carry the needles in upturned brushes. The fans are shared by all trees, so a near
// tree can hold tens of thousands of sprays and still cost the download only its trunk.
import { add, chance, clamp, cross, dot, len, materialId, matrix, Mesh, mix, mul, noise, ramp, spin, sprays, square, sub, unit } from "./lib.mjs";

const NEEDLES = materialId("needles");
const BARK = materialId("bark_pine");
const S = {
  side: sprays("needles", "side"),
  top: sprays("needles", "top"),
  tuft: sprays("needles", "tuft"),
  wide: sprays("needles", "wide"),
  mat: sprays("needles", "mat"),
  dead: sprays("needles", "dead"),
};
const UP = [0, 1, 0];

/** How far off (in metres of error) each level of a fan may start. */
export const FAN_ERRORS = [0, 0.012, 0.034, 0.1, 0.3];

/**
 * The kinds of fan. reach: metres from its foot to its tip; wide: how far it spreads to a side; dome: how much it
 * arches; thick: how high its shoots stand up over the twigs; sparse leaves gaps; round grows to all sides (the end of
 * a leader).
 */
export const FANS = [
  { id: "fan-a", seed: 1, reach: 1.25, wide: 0.62, dome: 0.12, thick: 0.62 },
  { id: "fan-b", seed: 2, reach: 1.35, wide: 0.55, dome: 0.10, thick: 0.50 },
  { id: "fan-c", seed: 3, reach: 1.1, wide: 0.66, dome: 0.15, thick: 0.70 },
  { id: "fan-d", seed: 4, reach: 1.2, wide: 0.6, dome: 0.08, thick: 0.36, sparse: 0.3 },
  { id: "long-a", seed: 5, reach: 1.65, wide: 0.5, dome: 0.1, thick: 0.54 },
  { id: "long-b", seed: 6, reach: 1.55, wide: 0.46, dome: 0.06, thick: 0.34, sparse: 0.22 },
  { id: "small-a", seed: 7, reach: 0.8, wide: 0.42, dome: 0.1, thick: 0.42 },
  { id: "small-b", seed: 8, reach: 0.72, wide: 0.4, dome: 0.12, thick: 0.46 },
  { id: "round-a", seed: 9, reach: 0.72, wide: 0.72, dome: 0.2, thick: 0.66, round: true },
  { id: "round-b", seed: 10, reach: 0.62, wide: 0.62, dome: 0.24, thick: 0.56, round: true },
  { id: "thin-a", seed: 11, reach: 1.1, wide: 0.45, dome: 0.03, thick: 0.16, sparse: 0.6 },
  // Died back: twigs and a few brown needles.
  { id: "bare-a", seed: 12, reach: 1.2, wide: 0.5, dome: 0.02, thick: 0.1, sparse: 0.98 },
];

/** A line that wanders: `turn` says where it wants to go at each step. */
export function wander(rng, at, dir, length, step, turn, wobble) {
  const n = Math.max(3, Math.round(length / step));
  const pts = [at];
  let d = unit(dir);
  for (let i = 1; i <= n; i++) {
    d = unit(add(turn(d, i / n, pts[pts.length - 1]), [rng.bell(wobble), rng.bell(wobble * 0.6), rng.bell(wobble)]));
    pts.push(add(pts[pts.length - 1], d, length / n));
  }
  return pts;
}
export const along = (pts, t) => {
  const f = clamp(t) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  return { p: mix(pts[i], pts[i + 1], f - i), d: unit(sub(pts[i + 1], pts[i])) };
};

const BARE = FANS.find((k) => k.id === "bare-a");

/** One fan: { wood: Mesh, leaves: Mesh }, foot at the origin, growing along x, flat in x and z. */
export function fan(kind, farOf) {
  const rng = chance(100 + kind.seed);
  const { reach: R, wide: W } = kind;
  const lines = [];
  const sites = [];
  const put = (pts, r0, r1, order) => lines.push({ pts, r0, r1, order });
  const height = (x, z) => kind.dome * (1 - ((x / R - 0.5) / 0.62) ** 2 - (z / W) ** 2 * 0.8);
  const flat = (d, t, p) => unit([d[0], mix(d[1], (height(p[0], p[2]) - p[1]) * 3.5 + 0.05, 0.6), d[2]]);
  const mains = kind.round ? 6 : 1;
  for (let m = 0; m < mains; m++) {
    const a = kind.round ? (m / mains) * 2 * Math.PI + rng.bell(0.25) : 0;
    const main = wander(rng, [0, 0, 0], [Math.cos(a), 0.12, Math.sin(a)], (kind.round ? R * rng.range(0.7, 1.05) : R), 0.11, flat, 0.09);
    put(main, kind.round ? 0.011 : 0.017 * (R / 1.2), 0.0045, 0);
    const n = Math.round((R * (kind.round ? 0.7 : 1)) / 0.095);
    for (let i = 0; i < n; i++) {
      const t = mix(kind.round ? 0.35 : 0.13, 0.96, (i + rng.range(-0.3, 0.3)) / n);
      const { p, d } = along(main, t);
      const s = (i % 2 ? 1 : -1) * (rng() < 0.1 ? -1 : 1);
      const l = W * (kind.round ? 0.42 : 1) * Math.pow(Math.sin(Math.PI * clamp(0.12 + 0.8 * t)), 0.8) * rng.range(0.62, 1.12);
      const side = unit(add(mul(d, mix(0.55, 1.1, t)), cross(d, UP), s * mix(1.15, 0.7, t)));
      const twig = wander(rng, p, side, Math.max(0.1, l), 0.075, flat, 0.11);
      put(twig, 0.0068 * Math.sqrt(l / W + 0.15), 0.0028, 1);
      const k = Math.floor(l / 0.1);
      for (let j = 1; j < k; j++) {
        const q = along(twig, (j + rng.range(-0.2, 0.3)) / k);
        const s2 = j % 2 ? 1 : -1;
        const l2 = rng.range(0.07, 0.19) * (1.15 - (0.5 * j) / k);
        const e = wander(rng, q.p, unit(add(q.d, cross(q.d, UP), s2 * rng.range(0.7, 1.2))), l2, 0.05, flat, 0.12);
        put(e, 0.0036, 0.0022, 2);
        sites.push({ ...along(e, 1), r: rng() });
      }
      sites.push({ ...along(twig, 1), r: rng() });
      if (l > 0.28) sites.push({ ...along(twig, 0.62), r: rng() });
    }
    sites.push({ ...along(main, 1), r: 0 }, { ...along(main, 0.82), r: rng() });
  }
  const live = sites.filter((s) => s.r >= (kind.sparse ?? 0) * 0.95 || s.r === 0);
  const gone = sites.filter((s) => !live.includes(s));
  // Shoots that stand up from the twigs and give the fan its body: high in lumps over its middle, none at the rim.
  const body = (x, z) => {
    const e = kind.round ? Math.hypot(x, z) / R : Math.hypot((x / R - 0.54) / 0.56, z / W);
    return kind.thick * Math.max(0, 1 - e * e) ** 0.55 * clamp(0.72 + 0.75 * noise(x * 3.3 + kind.seed * 7, 1.5, z * 3.3), 0.15, 1.3);
  };
  const upper = [];
  for (const q of live) {
    const top = body(q.p[0], q.p[2]);
    if (top < 0.06) continue;
    const n = top > 0.46 ? 3 : top > 0.22 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const p = add(q.p, [rng.bell(0.05), top * (n === 1 ? rng.range(0.5, 1) : (i + 1) / n + rng.range(-0.14, 0.06)), rng.bell(0.05)]);
      const c = kind.round ? [0, 0] : [R * 0.5, 0];
      const d = unit([(p[0] - c[0]) * 0.9 + rng.bell(0.22), 0.75, (p[2] - c[1]) * 1.1 + rng.bell(0.22)]);
      upper.push({ p, d, r: rng(), high: i === n - 1 });
      if (i === n - 1 && q.r < 0.6) put([q.p, mix(q.p, p, 0.55), p], 0.0036, 0.0022, 2);
    }
  }

  const wood = new Mesh(`${kind.id} wood`);
  const bark = {
    material: BARK,
    repeat: 0.16,
    tint: () => [0.78, 0.68, 0.62],
    // Dark underneath the needles.
    masks: (t, p) => [0.45 + 0.25 * clamp(p[0] < 0.2 ? 1 - p[0] * 4 : 0), 0, 0, clamp(len(p) / R) ** 1.4],
  };
  for (const [lod, least, sides] of [[0, 0, 4], [1, 0.0045, 3], [2, 0.009, 3]]) {
    wood.level(lod, [0, 0.006, 0.02][lod]);
    for (const l of lines) if (l.r0 > least && !(lod && l.order === 2)) wood.tube(lod ? l.pts.filter((_, i) => i % (lod + 1) === 0 || i === l.pts.length - 1) : l.pts, (t) => mix(l.r0, l.r1, t), l.order === 0 && !lod ? 5 : sides, bark);
  }
  wood.level(3, 0.06);
  wood.tri(0, 1, 2);

  // The needles. Light rolls over the fan as over one soft body: normals point away from a spot below its middle.
  const leaves = new Mesh(kind.id);
  const mid = kind.round ? [0, -0.26, 0] : [R * 0.5, -0.3, 0];
  const soft = (p, face, jitter) => {
    const o = unit([(p[0] - mid[0]) * 0.85, p[1] - mid[1], (p[2] - mid[2]) * 0.95]);
    const f = face[1] < 0 ? mul(face, -1) : face;
    return unit(add(add(o, f, 0.2), jitter, 0.14));
  };
  const edge = (p) => clamp(kind.round ? Math.hypot(p[0], p[2]) / R : Math.max(Math.abs(p[2]) / W, Math.abs(p[0] / R - 0.5) * 2));
  // The underside sees no sky: dark there and between the shoots, bright only where the tips stand free.
  const lift = (p) => clamp((p[1] - 0.02) / (kind.thick + 0.16));
  const masks = (p, t, h) => [clamp(mix(0.22, 1, clamp(lift(p) * 0.85 + h * 0.2 * t)) * mix(0.8, 1, edge(p) ** 2)), 0, 0, clamp(len(p) / R) ** 1.4 * mix(0.75, 1, t)];
  const tone = () => {
    const l = rng.range(0.84, 1.16);
    const warm = rng.bell(0.05);
    return [l * (1 + warm), l, l * (1 - warm * 1.2)];
  };
  const place = (site, s, o) => {
    const jitter = [rng.bell(1), rng.bell(0.6), rng.bell(1)];
    const t = tone();
    leaves.spray(s, o.at ?? site.p, o.x, o.y, { size: o.size, cuts: o.cuts, curl: o.curl ?? 0, material: NEEDLES, normal: (p, face) => soft(p, face, jitter), masks, tint: (q, a, h) => mul(t, mix(0.82, 1.08, h) * mix(0.52, 1.04, lift(q))) });
  };
  /** A brush on an upright shoot, seen from the side. */
  const upright = (site, size, cuts) => {
    const [side, up] = square(site.d);
    const a = rng.range(0, 6.28);
    place(site, rng.pick(S.tuft), { x: site.d, y: unit(add(mul(side, Math.cos(a)), up, Math.sin(a))), size, cuts, at: add(site.p, site.d, -0.11 * size) });
  };
  const standing = (site, size, cuts, turn, roll) => {
    // A picture seen from the side stands on its twig and leans out a little.
    let x = unit(add([site.d[0], 0, site.d[2]], [0, clamp(site.d[1], -0.2, 0.5), 0]));
    x = spin(x, UP, turn);
    const [side, up] = square(x);
    const y = unit(add(up, side, roll));
    const s = rng.pick(S.side);
    place(site, s, { x, y, size, cuts, curl: rng.range(-0.3, 0.3), at: add(site.p, x, -0.055 * size) });
  };
  const lying = (site, size, cuts, list = S.top) => {
    const a = rng.range(0, 6.28);
    const n = unit([rng.bell(0.3), 1, rng.bell(0.3)]);
    const x = unit(sub([Math.cos(a), 0, Math.sin(a)], mul(n, dot([Math.cos(a), 0, Math.sin(a)], n))));
    place(site, rng.pick(list), { x, y: cross(n, x), size, cuts, curl: rng.range(-0.25, 0.05), at: add(site.p, [0, 0.035, 0]) });
  };
  leaves.level(0, FAN_ERRORS[0]);
  live.forEach((s, i) => {
    standing(s, rng.range(0.85, 1.12), 4, rng.bell(0.45), rng.bell(0.35));
    if (i % 5 < 2) standing(s, rng.range(0.7, 0.98), 3, rng.sign() * rng.range(0.7, 1.5), rng.bell(0.3));
    if (i % 5 > 2) lying(s, rng.range(0.8, 1.05), 3);
  });
  for (const s of upper) {
    upright(s, rng.range(0.8, 1.15), 3);
    if (s.high) lying({ ...s, p: add(s.p, UP, -0.05) }, rng.range(0.75, 1.0), 3);
    if (s.high && s.r < 0.55) upright(s, rng.range(0.8, 1.1), 3);
  }
  for (const s of gone.filter((_, i) => i % 3 === 0)) {
    const [side, up] = square(s.d);
    place(s, rng.pick(S.dead), { x: s.d, y: unit(add(side, up, rng.bell(0.4))), size: rng.range(0.6, 1), cuts: 3 });
  }
  leaves.level(1, FAN_ERRORS[1]);
  live.forEach((s, i) => {
    if (i % 5 < 2) standing(s, rng.range(1.1, 1.35), 3, rng.bell(0.8), rng.bell(0.35));
    if (i % 5 === 3) lying(s, rng.range(1.15, 1.35), 2);
  });
  upper.forEach((s, i) => {
    if (s.high || i % 3 === 0) upright(s, rng.range(1.0, 1.3), 2);
    if (s.high && i % 3 === 1) lying({ ...s, p: add(s.p, UP, -0.05) }, rng.range(1.1, 1.3), 2);
  });
  // From here on whole twig ends in one picture.
  leaves.level(2, FAN_ERRORS[2]);
  live.forEach((s, i) => {
    if (i % 5 === 0) {
      const x = spin(unit([s.d[0], 0.12, s.d[2]]), UP, rng.bell(0.6));
      const [side, up] = square(x);
      place(s, rng.pick(S.wide), { x, y: unit(add(up, side, rng.bell(0.4))), size: rng.range(0.85, 1.1), cuts: 3, at: add(s.p, x, -0.2) });
    }
    if (i % 7 === 2) lying(s, rng.range(0.85, 1.05), 2, S.mat);
  });
  upper.forEach((s, i) => {
    if (i % 3 === 0) upright(s, rng.range(1.35, 1.7), 2);
    if (i % 8 === 4) lying(s, rng.range(0.7, 0.95), 2, S.mat);
  });
  // And the whole fan as pictures of itself: one along it, one across, one from above.
  const far = farOf?.(kind.id);
  leaves.level(3, FAN_ERRORS[3]);
  const board = (pic, o, x, y) => leaves.board(pic, o, x, y, NEEDLES, (p) => soft(p, cross(x, y), [0, 0, 0]), (p) => [mix(0.4, 1, lift(p)), 0, 0, clamp(len(p) / R)]);
  if (far) {
    const c = kind.round ? 0 : R * 0.5;
    board(far.side, [0, 0, 0], [1, 0, 0], UP);
    board(far.front, [c, 0, 0], [0, 0, 1], UP);
    board(far.top, [0, kind.dome * 0.4 + kind.thick * 0.45, 0], [1, 0, 0], [0, 0, -1]);
    leaves.level(4, FAN_ERRORS[4]);
    board(far.side, [0, 0, 0], unit([0.8, 0, 0.6]), UP);
    board(far.top, [0, kind.dome * 0.4 + kind.thick * 0.4, 0], [1, 0, 0], [0, 0, -1]);
  } else leaves.tri(0, 1, 2);
  return { kind, wood, leaves };
}

/**
 * Grows one tree in its own space: foot at the origin, y up, the wind has pushed it towards +x.
 * o: { seed, height, spread (half the crown's width), lean (how far the trunk sets off to +x, 0 to 1.4),
 *      rise (how strongly it turns up again), first (where along the trunk the boughs begin), boughs, girth, roots,
 *      reach (one long bough: { at, length, drop, turn }), oneSided, fanSize, dead,
 *      form: "wind" (all boughs streamed to one side), "dome" (wide and round, its boughs hang at the ends),
 *      "umbrella" (bare below, one flat roof), "tiers" (a few long boughs far apart, each with its own cloud of needles),
 *      "snag" (the top has died), lumps (round bough ends only, for trees seen from far off), hang (the trunk drops below its own foot), dying (share of bough ends gone bare) }
 * Gives { wood: Mesh, fans: [{ kind, matrix, shade }], crown }.
 */
export function pine(o) {
  const rng = chance(o.seed);
  const H = o.height;
  const R0 = o.girth ?? 0.03 + 0.021 * H;
  const lines = [];
  const fans = [];
  // Smaller trees make do with rounder wood.
  const D = H > 6.5 && o.reach ? 1 : 0.7;
  // The trunk sets off to one side, kinks where old boughs were, and flattens out under its own crown.
  const kinks = Array.from({ length: 9 }, () => [rng.bell(0.24), 0, rng.bell(0.24)]);
  const first = unit([Math.sin(o.lean), Math.cos(o.lean), rng.bell(0.12)]);
  const trunk = wander(rng, mul(first, -0.5), first, H * (1 + o.lean * 0.12) + 0.5, 0.22, (d, t) => {
    if (o.hang) return unit(add(add(mul(d, 0.8), t < 0.3 ? [1, 0.25, first[2]] : t < 0.8 ? [0.8, -0.75, first[2]] : [0.9, 0.35, first[2]], 0.3), kinks[Math.floor(t * 8.99)], 0.24));
    const aim = t < 0.78 ? unit([mix(first[0], 0.12, clamp(t * 1.5 * o.rise)), mix(Math.max(0.12, first[1]), 1, clamp(t * 1.6 * o.rise)), first[2]]) : [0.75, 0.5, first[2]];
    return unit(add(add(mul(d, 0.8), aim, 0.24), kinks[Math.floor(t * 8.99)], 0.24));
  }, 0.035).filter((_, i, l) => D === 1 || i % 2 === 0 || i === l.length - 1);
  const rTrunk = (t) => R0 * (Math.pow(1 - t * 0.86, 0.9) + 0.75 * Math.exp((-t * H) / 0.42)) * (1 - 0.1 * Math.floor(t * 6) * 0.5 * 0.4);
  lines.push({ pts: trunk, r: rTrunk, sides: D === 1 ? 20 : R0 > 0.12 ? 13 : 8, rough: 0.16 });

  const form = o.form ?? "wind";
  const taken = [];
  const free = (p, r) => taken.every((q) => Math.hypot(q[0] - p[0], (q[1] - p[1]) * 2.8, q[2] - p[2]) > r);
  const hang = (p, d, size, why) => {
    if (!free(p, (o.gap ?? 0.42) * size)) return false;
    taken.push(p);
    const kinds = why === "round" || o.lumps ? FANS.filter((f) => f.round) : why === "long" ? FANS.filter((f) => f.id.startsWith("long") || f.id === "fan-b") : why === "small" ? FANS.filter((f) => f.id.startsWith("small")) : FANS.filter((f) => /^(fan|small-a|thin)/.test(f.id));
    let kind = rng.pick(kinds);
    if (kind.id === "thin-a" && rng() > 0.35) kind = FANS[0];
    if (rng() < (o.dying ?? 0.03)) kind = BARE;
    // Nearly level, whatever the bough does; on a dome the outer ones hang.
    const x = unit([d[0], clamp(d[1], -0.12, 0.2) * 0.7 - (form === "dome" ? 0.05 + 0.3 * clamp(Math.hypot(p[0], p[2]) / o.spread) : 0) + rng.bell(0.05), d[2]]);
    const [z0, y0] = square(x);
    const y = unit(add(y0, z0, rng.bell(0.13)));
    fans.push({ kind: kind.id, x, y, p, size });
    return true;
  };

  const bough = (at, dir, length, r0, order, plane, droop) => {
    const pts = wander(rng, at, dir, length, (order ? 0.15 : 0.19) / D, (d, t, p) => {
      const lift = clamp((plane - p[1]) * 1.6, -0.55, 0.6) + (t > 0.75 ? 0.08 : -droop * (1 - t));
      return unit([d[0], mix(d[1], lift, 0.32), d[2]]);
    }, order ? 0.11 : 0.10);
    const line = { pts, end: 0.0135 };
    lines.push(line);
    Object.assign(line, { r: (t) => mix(r0, line.end, Math.pow(t, 0.75)) * (1 + 0.55 * Math.exp((-t * length) / (r0 * 2.2))), sides: Math.max(4, Math.round((r0 > 0.09 ? 12 : r0 > 0.045 ? 8 : r0 > 0.025 ? 6 : 5) * D)), rough: r0 > 0.03 ? 0.13 : 0.06 });
    const F = o.fanSize ?? 1;
    const tip = along(pts, 1);
    // Where the crown is full already, the bough just thins out.
    if (!hang(add(tip.p, tip.d, -0.12 * F), tip.d, F * rng.range(0.85, 1.05), order ? "" : "long")) line.end = 0.004;
    // Side boughs, turn about, longest in the middle; what is left between them carries fans of its own.
    const gap = (order ? 0.42 : 0.5) * F;
    const n = Math.floor((length * (order ? 0.75 : 0.72)) / gap);
    for (let i = 0; i < n; i++) {
      const t = mix(order ? 0.28 : 0.3, 0.97, (i + rng.range(0, 0.6)) / n);
      const { p, d } = along(pts, t);
      const s = (i % 2 ? 1 : -1) * (rng() < 0.12 ? -1 : 1);
      const side = unit(add(mul(d, rng.range(0.5, 1.0)), cross(d, UP), s));
      const l = length * (order ? 0.36 : 0.42) * Math.sin(Math.PI * clamp(0.2 + 0.75 * t)) * rng.range(0.7, 1.2);
      const r = r0 * mix(0.55, 0.3, t);
      if (!order && l > 0.55 * F) bough(p, side, l, Math.max(0.016, r), 1, plane + rng.bell(0.09), droop * 0.4);
      else if (l > 0.16) {
        const e = wander(rng, p, side, Math.max(0.16, l * 0.6), 0.1, (d2) => d2, 0.1);
        const e1 = along(e, 1);
        if (hang(e1.p, e1.d, F * rng.range(0.72, 0.98), rng() < 0.3 ? "small" : "")) lines.push({ pts: e, r: (q) => mix(Math.max(0.012, r * 0.7), 0.0125, q), sides: 5, rough: 0.05 });
      }
      // A second and third storey on short uprights: it is what makes a cloud of needles out of a flat bough.
      if (o.lumps || t < 0.42) continue;
      const high = F * Math.sin(Math.PI * clamp(t * 0.95)) * rng.range(0.34, 0.62) + 0.12;
      const e = wander(rng, p, [d[0] * 0.5 + rng.bell(0.4), 1, d[2] * 0.5 + rng.bell(0.4)], high, 0.12, (d2) => d2, 0.14);
      const e1 = along(e, 1);
      if (hang(e1.p, [d[0] + rng.bell(0.7), 0.08, d[2] + rng.bell(0.7)], F * rng.range(0.7, 0.95), rng() < 0.35 ? "round" : "small")) lines.push({ pts: e, r: (q) => mix(Math.max(0.011, r * 0.5), 0.010, q), sides: 4, rough: 0.05 });
    }
  };

  const N = o.boughs;
  let az = rng.range(0, 6.28);
  const roof = along(trunk, 1).p[1];
  const floors = o.storeys ?? 4;
  const storeys = Array.from({ length: floors }, (_, i) => mix(o.first, 0.97, (i + (i ? rng.range(-0.12, 0.12) : 0)) / (floors - 1)));
  for (let i = 0; i < N; i++) {
    let t = mix(o.first, 0.985, Math.pow((i + rng.range(0, 0.35)) / N, form === "umbrella" ? 0.6 : 0.85));
    if (form === "tiers") t = Math.min(0.985, storeys[i % storeys.length] + rng.range(0, 0.025));
    az += 2.39996 + rng.bell(0.3);
    let c = Math.cos(az);
    // The windward side stays bare: most of those boughs are turned round or stunted.
    if (c < -0.1 && rng() < (o.oneSided ?? 0.6)) {
      az += Math.PI + rng.bell(0.5);
      c = Math.cos(az);
    }
    const { p, d } = along(trunk, t);
    const u = clamp((t - o.first) / (1 - o.first));
    const lee = clamp(c * 0.5 + 0.5);
    let l;
    let plane;
    if (form === "dome") {
      l = o.spread * Math.sqrt(1 - 0.86 * u * u) * mix(0.78, 1.1, lee) * rng.range(0.85, 1.12);
      plane = p[1] + mix(-0.14, 0.05, u) * l + rng.bell(0.08);
    } else if (form === "umbrella") {
      l = o.spread * mix(0.95, 0.6, u) * mix(0.62, 1.1, lee) * rng.range(0.7, 1.15);
      plane = roof - 0.13 * l - rng.range(0, 0.3);
    } else if (form === "tiers") {
      l = o.spread * mix(1.12, 0.55, u) * mix(0.45, 1.1, lee) * rng.range(0.7, 1.15);
      plane = p[1] + mix(0.02, 0.12, u) * l + rng.bell(0.05);
    } else {
      const shape = t < 0.55 ? mix(0.7, 1, (t - o.first) / (0.55 - o.first + 1e-3)) : mix(1, 0.52, (t - 0.55) / 0.45);
      l = o.spread * shape * mix(0.52, 1.1, lee) * rng.range(0.78, 1.15);
      plane = p[1] + mix(-0.12, 0.28, t) * l * 0.6 + rng.bell(0.08);
    }
    const dir = unit(add([c, form === "umbrella" ? 0.55 : mix(-0.05, 0.42, t), Math.sin(az)], d, 0.18));
    if (form === "snag" && u > 0.45) {
      // Dead top: grey spars without a needle.
      const pts = wander(rng, p, dir, l * rng.range(0.35, 0.75), 0.16, (e) => add(e, [0, -0.02, 0]), 0.13);
      const r = 0.012 + 0.014 * l;
      lines.push({ pts, r: (q) => mix(r, 0.006, q), sides: 5, rough: 0.1, grey: 1 });
      for (let k = 0; k < 3; k++) {
        const q = along(pts, rng.range(0.35, 0.95));
        lines.push({ pts: wander(rng, q.p, [q.d[0] + rng.bell(0.8), rng.bell(0.4), q.d[2] + rng.bell(0.8)], l * rng.range(0.14, 0.3), 0.1, (e) => e, 0.18), r: (k2) => mix(r * 0.45, 0.004, k2), sides: 4, rough: 0, grey: 1 });
      }
      continue;
    }
    bough(p, dir, l, Math.min(rTrunk(t) * 0.62, 0.018 + 0.02 * l), 0, plane, 0.1);
  }
  if (o.reach) {
    const { p } = along(trunk, o.reach.at);
    const a = o.reach.turn ?? 0;
    bough(p, unit([Math.cos(a), 0.05, Math.sin(a)]), o.reach.length, rTrunk(o.reach.at) * 0.66, 0, p[1] - o.reach.drop, 0.16);
  }
  // The leader ends in a flat cap of its own.
  const top = along(trunk, 1);
  for (let i = 0; i < (form === "snag" ? 0 : 4 + Math.round(o.spread)); i++) {
    const a = i * 2.39996 + rng.bell(0.3);
    const r = 0.42 * Math.sqrt(i) * (o.fanSize ?? 1);
    hang(add(top.p, [Math.cos(a) * r, -0.05 * r + 0.06, Math.sin(a) * r]), [Math.cos(a), 0.05, Math.sin(a)], (o.fanSize ?? 1) * rng.range(0.8, 1.1), i < 2 ? "round" : "small");
  }

  // Dead wood: stubs and broken twigs where the crown has climbed on.
  for (let i = 0; i < (o.dead ?? 5); i++) {
    const t = rng.range(0.16, Math.max(0.3, o.first + 0.15));
    const { p } = along(trunk, t);
    const a = rng.range(0, 6.28);
    const l = rng.range(0.12, 0.3 + 0.07 * H);
    const pts = wander(rng, p, [Math.cos(a), rng.range(-0.25, 0.3), Math.sin(a)], l + rTrunk(t), 0.09, (d) => add(d, [0, -0.05, 0]), 0.16);
    const r = rTrunk(t) * rng.range(0.12, 0.26);
    lines.push({ pts, r: (q) => mix(r, r * 0.35, q), sides: 6, rough: 0.12, grey: 1 });
    for (let j = 0; j < 2; j++) {
      const q = along(pts, rng.range(0.4, 0.9));
      const e = wander(rng, q.p, [rng.bell(1), rng.bell(0.4), rng.bell(1)], l * 0.5, 0.07, (d) => d, 0.2);
      lines.push({ pts: e, r: (k) => mix(r * 0.35, 0.004, k), sides: 4, rough: 0, grey: 1 });
    }
  }
  // Roots: they run out over the rock and grip it, thick where they leave the trunk.
  const nr = o.roots ?? 7;
  for (let i = 0; i < nr; i++) {
    const a = (i / nr) * 6.283 + rng.bell(0.22);
    const l = (0.7 + 0.12 * H) * rng.range(0.6, 1.25);
    const pts = wander(rng, [Math.cos(a) * R0 * 0.35, 0.05 + R0 * 0.6, Math.sin(a) * R0 * 0.35], [Math.cos(a), -0.25, Math.sin(a)], l, 0.1, (d, t, p) => unit([d[0], mix(d[1], clamp((0.02 - 0.16 * t * l - p[1]) * 3, -1, 0.7), 0.5), d[2]]), 0.17);
    const r = R0 * rng.range(0.3, 0.52);
    lines.push({ pts, r: (t) => mix(r, 0.015, Math.pow(t, 0.7)), sides: 8, rough: 0.2, root: 1 });
  }

  // How closed in each point of the crown is: many fans above it make it dark.
  const shut = (p) => {
    let s = 0;
    for (const f of fans) {
      const c = add(f.p, f.x, 0.55 * f.size);
      const dy = c[1] - p[1];
      if (dy > -0.05 && dy < 3) s += Math.exp(-((c[0] - p[0]) ** 2 + (c[2] - p[2]) ** 2) / (0.55 + 0.5 * dy)) * Math.exp(-dy * 0.45);
    }
    return s;
  };
  const wood = new Mesh(o.id ?? `pine ${o.seed}`).level(0);
  const stem = lines[0];
  lines.sort((a, b) => (b === stem) - (a === stem) || b.r(0.2) - a.r(0.2));
  for (const l of lines)
    wood.tube(l.pts, l.r, l.sides, {
      material: BARK,
      repeat: l.r(0.3) > 0.1 ? 0.62 : l.r(0.3) > 0.03 ? 0.4 : 0.22,
      rough: l.rough,
      cap: !!l.grey,
      // Old plates below are grey, the young bark higher up is orange.
      tint: (t, p) => (l.grey ? [0.95, 0.98, 1.0] : mix([0.92, 0.88, 0.86], [1.22, 0.92, 0.72], ramp(0.35, 0.85, p[1] / Math.max(H * 0.9, 1)) * (0.7 + 0.3 * noise(p[0] * 2, p[1] * 2, p[2] * 2)))),
      masks: (t, p, n) => [clamp(1 / (1 + 0.55 * shut(p))) * (n[1] < -0.4 ? 0.72 : 1) * (l === lines[0] ? 1 : mix(0.8, 1, ramp(0, 0.12, t))), 0, l.root || p[1] < 0.9 ? 0.55 * ramp(1.1, 0.0, p[1]) + (n[1] > 0.4 ? 0.2 : 0) : n[1] > 0.6 ? 0.22 : 0, 0],
    });
  let lo = [1e9, 1e9, 1e9];
  let hi = [-1e9, -1e9, -1e9];
  for (const f of fans) {
    lo = lo.map((v, k) => Math.min(v, f.p[k]));
    hi = hi.map((v, k) => Math.max(v, f.p[k]));
  }
  return {
    name: o.id,
    wood,
    lines,
    fans: fans.map((f) => {
      const c = add(f.p, f.x, 0.6 * f.size);
      const dark = 1 / (1 + 0.42 * Math.max(0, shut(add(c, UP, 0.12)) - 0.6));
      const l = mix(0.55, 1, dark) * rng.range(0.9, 1.1);
      const warm = rng.bell(0.035);
      return { kind: f.kind, matrix: matrix(f.x, f.y, cross(f.x, f.y), f.size, f.p), tint: [l * (1 + warm), l, l * (1 - warm)], phase: rng.range(0, 6.28) };
    }),
    crown: { lo, hi },
  };
}

/** The pines that stand near enough to be looked at. */
export const TREES = [
  // Leans far out over the drop, like the Welcoming Pine: two long boughs held out over nothing.
  { id: "hero-abyss", seed: 401, height: 7.6, spread: 4.6, lean: 0.95, rise: 0.55, first: 0.42, boughs: 13, oneSided: 0.85, girth: 0.27, fanSize: 1.12, reach: { at: 0.46, length: 7.4, drop: 0.7, turn: 0.25 }, dead: 7, roots: 9 },
  // Tall, bare below, four storeys far apart.
  { id: "hero-tall", seed: 402, height: 13.2, spread: 5.0, form: "tiers", storeys: 4, lean: 0.16, rise: 1, first: 0.46, boughs: 20, oneSided: 0.72, girth: 0.33, fanSize: 1.15, reach: { at: 0.55, length: 6.8, drop: 0.5, turn: -0.2 }, dead: 11, roots: 8 },
  // One great bough at eye height, for reaching into the picture.
  { id: "hero-bough", seed: 403, height: 9.2, spread: 4.4, lean: 0.42, rise: 0.8, first: 0.36, boughs: 14, oneSided: 0.75, girth: 0.29, fanSize: 1.12, reach: { at: 0.4, length: 6.6, drop: 0.2, turn: -0.15 }, dead: 8, roots: 8 },
  // Old and wide, a round roof whose ends hang.
  { id: "hero-wide", seed: 404, height: 6.6, spread: 5.0, form: "dome", lean: 0.22, rise: 1, first: 0.40, boughs: 21, oneSided: 0.25, girth: 0.33, fanSize: 1.15, dead: 6, roots: 9 },
  { id: "mid-a", seed: 411, height: 6.4, spread: 3.3, form: "umbrella", lean: 0.35, rise: 0.9, first: 0.56, boughs: 14, oneSided: 0.45, fanSize: 1.2, dead: 7 },
  { id: "mid-b", seed: 412, height: 8.4, spread: 3.6, form: "tiers", storeys: 5, lean: 0.12, rise: 1, first: 0.3, boughs: 18, oneSided: 0.8, fanSize: 1.2, dead: 8 },
  { id: "mid-c", seed: 413, height: 5.0, spread: 3.2, lean: 0.75, rise: 0.7, first: 0.36, boughs: 11, oneSided: 0.8, fanSize: 1.15 },
  { id: "mid-d", seed: 414, height: 9.6, spread: 2.8, form: "snag", lean: 0.12, rise: 1, first: 0.3, boughs: 18, oneSided: 0.6, fanSize: 1.15, dying: 0.22, dead: 14 },
  { id: "mid-e", seed: 415, height: 4.2, spread: 2.9, form: "dome", lean: 0.3, rise: 0.9, first: 0.3, boughs: 15, oneSided: 0.35, fanSize: 1.1 },
  { id: "mid-f", seed: 416, height: 7.0, spread: 3.5, lean: 0.5, rise: 0.8, first: 0.42, boughs: 13, oneSided: 0.85, fanSize: 1.2, reach: { at: 0.5, length: 5.2, drop: 0.5, turn: 0.4 }, dying: 0.08 },
  // Out of cracks: they start level and turn up, or hang.
  { id: "cliff-a", seed: 421, height: 3.4, spread: 1.6, hang: true, lean: 1.3, rise: 0.5, first: 0.34, boughs: 7, oneSided: 0.6, fanSize: 0.78, roots: 5, girth: 0.095, dead: 4 },
  { id: "cliff-b", seed: 422, height: 1.8, spread: 1.4, form: "dome", lean: 1.2, rise: 0.8, first: 0.36, boughs: 6, oneSided: 0.6, fanSize: 0.66, roots: 5, girth: 0.07, dead: 2 },
  { id: "cliff-c", seed: 423, height: 3.3, spread: 1.8, lean: 1.05, rise: 0.8, first: 0.42, boughs: 7, oneSided: 0.8, fanSize: 0.8, roots: 6, girth: 0.10, dead: 3 },
  { id: "cliff-d", seed: 424, height: 1.3, spread: 1.0, lean: 1.1, rise: 0.8, first: 0.3, boughs: 5, oneSided: 0.6, fanSize: 0.58, roots: 4, girth: 0.055, dead: 1 },
  // For the later stops. Dead ones: smoke and lightning have left only grey spars.
  { id: "snag-a", seed: 431, height: 6.8, spread: 2.3, form: "snag", lean: 0.22, rise: 0.9, first: 0.32, boughs: 13, oneSided: 0.6, dying: 0.85, dead: 12, girth: 0.17 },
  { id: "snag-b", seed: 432, height: 4.4, spread: 1.9, form: "snag", lean: 0.7, rise: 0.7, first: 0.3, boughs: 9, oneSided: 0.8, dying: 0.7, dead: 9, girth: 0.12 },
  // The guest pine: a leaning bole, then flat storeys of needles held far out to one side.
  { id: "hero-guest", seed: 436, height: 8.6, spread: 4.2, form: "tiers", storeys: 5, lean: 0.62, rise: 0.75, first: 0.36, boughs: 19, oneSided: 0.92, girth: 0.3, fanSize: 1.12, reach: { at: 0.42, length: 7.8, drop: 0.35, turn: 0.1 }, dead: 8, roots: 9 },
  // Shapes that are no flat pads: a full young tree, a low sprawling one, a bushy one and one that hangs far down a wall.
  { id: "mid-g", seed: 441, height: 7.6, spread: 2.5, lean: 0.08, rise: 1, first: 0.16, boughs: 23, oneSided: 0.12, fanSize: 1.2, dead: 5 },
  { id: "mid-h", seed: 442, height: 4.6, spread: 3.9, form: "dome", lean: 0.85, rise: 0.35, first: 0.3, boughs: 15, oneSided: 0.5, fanSize: 1.2, dead: 6, roots: 8 },
  { id: "cliff-f", seed: 443, height: 2.9, spread: 1.35, lean: 0.35, rise: 1, first: 0.14, boughs: 11, oneSided: 0.2, fanSize: 0.78, roots: 5, girth: 0.09, dead: 2 },
  { id: "cliff-g", seed: 444, height: 4.8, spread: 1.5, hang: true, lean: 1.35, rise: 0.4, first: 0.24, boughs: 11, oneSided: 0.5, fanSize: 0.8, roots: 5, girth: 0.12, dead: 5, dying: 0.1 },
  { id: "cliff-e", seed: 425, height: 2.6, spread: 1.5, form: "umbrella", lean: 0.7, rise: 1, first: 0.5, boughs: 6, oneSided: 0.5, fanSize: 0.7, roots: 5, girth: 0.08, dying: 0.2, dead: 4 },
];
