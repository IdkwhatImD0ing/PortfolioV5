// The mountains of the nine later stops, the ridges between them and the island in the cloud sea.
// Places and heights come from src/stage/scene/layout.ts. Every stop is written in its own plan (x to the right,
// y away from its entrance), the way its builder writes the buildings.
//
// Level ground: `floor` cuts 0.45 m under the walking height where people have laid stone; lawns are soil bodies that
// reach the walking height; bare rock round them ends near it.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { body, dice, mass, seat } from "./bodies.mjs";

const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const rad = (d) => (d * Math.PI) / 180;
/** Stone laid by people starts this far under where they walk. */
export const FLOOR = 0.45;

const cut = (kind, p, a, b = [], c = []) => ({ kind, p: [...p, 0, 0, 0].slice(0, 3), a: [...a, 0, 0, 0, 0].slice(0, 4), b: [...b, 0, 0, 0, 0].slice(0, 4), c: [...c, 0, 0, 0, 0].slice(0, 4) });
/** A way cut along a crest, from one point to the other: level across, sloping along, solid for `thick` below. */
const ramp = (a, b, half, thick = 6) => cut(5, [half, thick], [a[0], a[2], b[0], b[2]], [a[1], b[1]]);
/** A crack that runs from a point: length, width where it starts, depth there; it wanders and closes. */
const crackCut = (at, way, long, wide, deep) => cut(6, [long, wide, deep], [...at], [Math.cos(way), Math.sin(way)]);
/** A flat face that looks along `way` (radians in the plan, x to z). half = half its width and height. */
const flat = (at, way, half, feather) => cut(7, [feather], at, [Math.cos(way), Math.sin(way), ...half]);
/** A round hole driven into the rock along `way`, starting `front` metres before `at`. */
const hole = (at, way, r, front, deep) => cut(8, [r, front, deep], at, [Math.cos(way), Math.sin(way)]);
/** A slot open to the sky: floor height, half width, how far it reaches forward and back along `way`. */
const slot = (at, way, half, front, back, lean = 0, widen = 0) => cut(9, [half, front, back], at, [Math.cos(way), Math.sin(way), lean, widen]);
const pond = (at, half, level, depth) => cut(10, [level, depth], [...at, ...half]);
const under = (at, half, y, soft) => cut(11, [y, soft], [...at, ...half]);
/** The mountain stays as it is along a built way: `side` metres to both sides, `deep` below the ground at its two ends. */
export const keepWay = (a, b, side, deep) => cut(14, [side, deep], [a[0], a[2], b[0], b[2]], [a[1], b[1]]);
/** And where people have built against a wall. half = half its width along x, its height, its width along z. */
const keepWall = (at, half, soft, told = 0) => cut(15, [soft, told], [...at, half[1]], [half[0], half[2]]);

/** Writes in a stop's plan. */
function plan(id) {
  const s = L.stopOf(id);
  const at = (x, y) => {
    const p = L.stopPoint(s, x, y);
    return [p[0], p[2]];
  };
  return {
    s,
    at,
    y: s.at[1],
    /** a lump of rock: `up` = its top over the walking height */
    rock: (x, y, half, up, o = {}) => mass(at(x, y), half, s.at[1] + up, { ...o, top2: o.up2 === undefined ? undefined : s.at[1] + o.up2, turn: -s.yaw + (o.turn ?? 0) }),
    /** a floor for laid stone */
    floor: (x, y, half, o = {}) => seat(at(x, y), half, s.at[1] - FLOOR + (o.up ?? 0), { r: 1, thick: 9, ...o, turn: -s.yaw + (o.turn ?? 0) }),
    round: (x, y, r, o = {}) => seat(at(x, y), [r, r], s.at[1] - FLOOR + (o.up ?? 0), { r, thick: 9, ...o }),
    /** soil that runs in under a floor */
    laid: (x, y, half, soft = 0.7) => {
      // The soil shader knows only boxes along the axes: a floor turned in the plan is covered with squares.
      const q = Math.min(...half);
      const n = Math.max(1, Math.ceil(Math.max(...half) / q));
      const long = half[0] >= half[1];
      return Array.from({ length: n }, (_, i) => {
        const d = n === 1 ? 0 : (-1 + (2 * i) / (n - 1)) * (Math.max(...half) - q);
        return under(at(x + (long ? d : 0), y + (long ? 0 : d)), [q * 0.76, q * 0.76], s.at[1] - 1.1, soft + q * 0.3);
      });
    },
    // Seen from far off the sea still lies low, and one would look under the end of a spur (SEA_CAP, SHOWS_FROM).
    low: { library: 36, steles: 70, scroll: 72, formation: 74, abode: 78, summit: 150 }[id] ?? s.sea - 46,
    /** Something is built from here to there: the mountain stays. */
    keep: (x0, y0, x1, y1, side, deep) => keepWay([at(x0, y0)[0], s.at[1], at(x0, y0)[1]], [at(x1, y1)[0], s.at[1], at(x1, y1)[1]], side, deep),
    /** The way a long rock lies that runs out from the middle at this compass. */
    out: (deg) => deg - 90,
    /**
     * Chasms that part the cliff into buttresses: [compass in the plan (0 = away from the entrance, clockwise), how far
     * in, half width]. They come before the floors in a mountain's cuts, so floors stay whole over them.
     */
    chasms: (r, rows) =>
      rows.map(([deg, deep, half]) => {
        const p = at(Math.sin(rad(deg)) * r, Math.cos(rad(deg)) * r);
        return slot([p[0], s.sea - 30, p[1]], Math.atan2(p[1] - s.at[2], p[0] - s.at[0]) + rad(((deg * 7) % 30) - 15), half, 30, deep, 0, 0.006);
      }),
  };
}

/** Lower heads and buttresses grown together with a mountain, all the way round. */
function skirtOf(p, r, o = {}) {
  const roll = dice(o.seed ?? p.s.hold);
  const n = o.n ?? 11;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i + 0.7 * roll()) * (360 / n);
    if ((o.skip ?? []).some(([from, to]) => a > from && a < to)) continue;
    const q = r * (0.13 + 0.13 * roll());
    const d = r * (0.93 + 0.13 * roll());
    const up = -(4 + (p.y - p.s.sea) * (0.1 + 0.95 * roll() ** 1.2));
    out.push(p.rock(Math.sin(rad(a)) * d, Math.cos(rad(a)) * d, [q * 0.5, q * 0.25], up, { r: q * 0.75, turn: a + 60 * roll(), crown: q * 0.9, dome: q, tops: q * 1.3, sides: q * 0.35, skirt: 9 }));
  }
  return out;
}

/**
 * Spurs that run out from a mountain and step down into the cloud, so that it stands on something and has no even
 * outline: [compass in the plan, top at the root and at the end over the walking height, length, thickness].
 */
function spurs(p, r, rows) {
  return rows.flatMap(([deg, up0, up1, long, q], k) => {
    const roll = dice(p.s.hold * 7 + k * 101);
    const n = Math.max(2, Math.round(long / 11));
    return Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      const a = deg + (roll() - 0.5) * 9 + t * 8 * (k % 2 ? 1 : -1);
      const d = r + long * t;
      const w = q * (1 - 0.35 * t) * (0.8 + 0.5 * roll());
      const up = up0 + (up1 - up0) * t ** 1.3 - (i % 2 ? 4 + 9 * roll() : 0);
      return p.rock(Math.sin(rad(a)) * d, Math.cos(rad(a)) * d, [(long / n) * 0.62, w * 0.35], up, { r: w * 0.55, turn: p.out(deg) + (roll() - 0.5) * 34, crown: w * (0.5 + roll()), dome: w * 0.8, tops: w * 0.8, sides: w * 0.22, skirt: 7 + 9 * roll(), gully: w * 0.35 });
    });
  });
}

export function stopBodies() {
  const list = [];
  const add = (id, stop, origin, masses, o) => list.push({ ...body(id, origin, masses, { group: "near", broken: 0.8, cell: 0.42, ...o }), stop });

  // ---- 炼器峰: a court under a wall of rock that the hall is built into ----
  {
    const p = plan("forge");
    const o = p.at(0, 0);
    add("forge-rock", "forge", [o[0], p.y, o[1]], [
      p.rock(0, -4, [22, 18], 0.4, { r: 30, crown: 2.5, dome: 8, tops: 4, sides: 3, skirt: 8 }),
      p.rock(0, -52, [6, 8], 0.2, { r: 4.5, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(-51, -8.6, [5, 5], 0.2, { r: 4.5, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      // The shelf the chimneys rise from, and the wall behind it in three heads.
      p.rock(0, 46, [26, 4], 15, { r: 6, crown: 3, dome: 6, tops: 5, sides: 2, skirt: 5 }),
      p.rock(-12, 64, [13, 6], 58, { r: 9, turn: 12, crown: 26, dome: 14, tops: 18, sides: 4, gully: 14, skirt: 7 }),
      p.rock(23, 61, [9, 5], 42, { r: 8, turn: -14, crown: 22, dome: 12, tops: 16, sides: 3, gully: 9, skirt: 7 }),
      p.rock(-38, 52, [7, 5], 33, { r: 7, turn: 34, crown: 18, dome: 10, tops: 13, sides: 3, gully: 7, skirt: 7 }),
      p.rock(43, 45, [6, 4], 21, { r: 6, turn: -40, crown: 11, dome: 8, tops: 9, sides: 2.5, skirt: 7 }),
      p.rock(-53, 27, [4, 5], 13, { r: 5, turn: 10, crown: 7, dome: 6, tops: 7, sides: 2, skirt: 8 }),
      p.rock(55, 22, [3, 5], 7, { r: 4.5, turn: -8, crown: 4, dome: 5, tops: 5, sides: 2, skirt: 8 }),
      p.rock(48, -28, [2, 3], 2.6, { r: 3.4, turn: 30, crown: 2, dome: 4, tops: 3, sides: 1.2, skirt: 8 }),
      ...skirtOf(p, 54, { seed: 11, n: 10, skip: [[315, 360], [0, 45]] }),
      ...spurs(p, 52, [[-128, -9, -38, 34, 13], [104, -6, -34, 26, 14]]),
    ], {
      turn: 20, low: p.low, joints: [7, 9.5, 3, 7.5], open: 1.2, seed: 1201, story: 1, tiers: 22, tone: [0.1, -0.1], lean: [0.02, 0.03],
      cuts: [...p.chasms(53, [[118, 9, 2.4], [151, 7, 1.6], [203, 9, 2.8], [238, 12, 2.2], [286, 9, 3]]), p.floor(0, -7, [47.6, 42.6], { r: 42, thick: 12 }), p.floor(0, -52, [6.4, 6.6]), p.floor(-50.5, -8.6, [5.4, 5.6])],
    });
  }

  // ---- 论剑台: a pillar with its head cut flat; the sword's cracks ----
  {
    const p = plan("arena");
    const o = p.at(0, 0);
    const blade = p.at(0, 40);
    // Out of the platform's middle, through the blade.
    const out = Math.atan2(blade[1] - o[1], blade[0] - o[0]);
    add("arena-rock", "arena", [o[0], p.y, o[1]], [
      // It draws in below its head: a pillar, not a table.
      p.rock(0, 0, [16, 16], 0.5, { r: 28.5, crown: 2.6, dome: 8, tops: 3, sides: 3, skirt: -13 }),
      p.rock(0, -43, [5, 3], 0.2, { r: 3.5, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 8 }),
      // Under the judges.
      p.rock(39, 0, [4, 25], 0.4, { r: 6, crown: 1.5, dome: 5, tops: 3, sides: 2, skirt: 6 }),
      p.rock(-12, 40, [3, 3], 0.2, { r: 3.4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 8 }),
      // The rock stands up a little where the blade has burst it.
      p.rock(6.5, 42, [1.4, 1.5], 3.4, { r: 2.4, turn: 25, crown: 2.6, dome: 3, tops: 2.5, sides: 1, skirt: 8 }),
      p.rock(-6.8, 44, [1.2, 1.2], 1.8, { r: 2, turn: -30, crown: 1.6, dome: 3, tops: 2, sides: 1, skirt: 8 }),
      ...skirtOf(p, 47, { seed: 23, n: 8 }),
      // What was left of the head when it was cut flat: a horn behind the judges and a lower one over the gorge.
      p.rock(60, 14, [4, 6], 17, { r: 6, turn: 12, crown: 15, dome: 9, tops: 9, sides: 3, gully: 7, skirt: 11 }),
      p.rock(55, -14, [3, 5], 5, { r: 5, turn: -20, crown: 9, dome: 7, tops: 7, sides: 2, gully: 4, skirt: 12 }),
      p.rock(-51, 13, [3, 4], 8, { r: 5, turn: 24, crown: 10, dome: 7, tops: 7, sides: 2, gully: 4, skirt: 10 }),
      ...spurs(p, 46, [[-138, -10, -44, 30, 14], [118, -12, -40, 30, 15], [-76, -16, -46, 26, 11]]),
    ], {
      turn: 50, low: p.low, joints: [6.2, 8.2, 3, 10], open: 1.35, broken: 0.85, seed: 1301, lean: [0.035, -0.05], story: 1, tiers: 31, tone: [-0.45, 0.06],
      cuts: [
        ...p.chasms(46, [[24, 13, 2.6], [71, 9, 1.8], [128, 14, 3], [163, 9, 1.6], [214, 13, 2.4], [262, 10, 3.2], [318, 9, 1.8]]),
        // Where the chains are pinned round the blade.
        p.keep(-18, 40, 20, 42, 8, 9),
        p.round(0, 0, 34.6, { thick: 13 }), p.floor(0, -42.4, [6.2, 5]),
        ...[-31, 0, 31].map((a) => p.floor(Math.cos(rad(a)) * 40.8, Math.sin(rad(a)) * 40.8, [6.6, 12], { turn: -a })),
        p.floor(-11.4, 38.5, [2.6, 5.5]),
        // The slot the blade stands in, open towards the gorge, and what ran from it.
        slot([blade[0], p.y - 42, blade[1]], out, 3.5, 1.1, 1.0, 0),
        crackCut([blade[0], p.y, blade[1]], out + Math.PI + 0.10, 25, 1.5, 9), crackCut([blade[0], p.y, blade[1]], out + Math.PI - 0.62, 17, 1.0, 6), crackCut([blade[0], p.y, blade[1]], out + Math.PI + 0.85, 15, 0.9, 6),
        crackCut([blade[0], p.y, blade[1]], out + 1.62, 13, 1.3, 26), crackCut([blade[0], p.y, blade[1]], out - 1.5, 14, 1.2, 30), crackCut([blade[0], p.y, blade[1]], out + 0.2, 9, 2.2, 44),
      ],
    });
    // 苍龙岭: a knife of rock up to the Mission Hall. The steps are cut by the arena's builder.
    const a = [-69, 119, -503];
    const b = [-118, 140, -586];
    const d = [b[0] - a[0], b[2] - a[2]];
    const len = Math.hypot(...d);
    const turn = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
    const roll = dice(77);
    const spine = [];
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6 - 0.03;
      const t1 = (i + 1) / 6 + 0.03;
      const y = (t) => a[1] + (b[1] - a[1]) * t;
      const mid = [(t0 + t1) / 2, (roll() - 0.5) * 1.6];
      spine.push(mass([a[0] + d[0] * mid[0] - (d[1] / len) * mid[1], a[2] + d[1] * mid[0] + (d[0] / len) * mid[1]], [((t1 - t0) * len) / 2, 0.3], y(t0) + 0.2, { top2: y(t1) + 0.2, turn: turn + (roll() - 0.5) * 6, r: 2.3, crown: 1.6, dome: 2.6, tops: 1.6, sides: 1, skirt: 30 + 14 * roll() }));
      const side = i % 2 ? 1 : -1;
      const q = 3 + 2.5 * roll();
      spine.push(mass([a[0] + d[0] * mid[0] - (d[1] / len) * side * (7 + 4 * roll()), a[2] + d[1] * mid[0] + (d[0] / len) * side * (7 + 4 * roll())], [q, q * 0.4], y(mid[0]) - 14 - 24 * roll(), { turn: turn + 40 * roll(), r: q * 0.7, crown: q * 2, dome: q, tops: q * 2, sides: 1.6, skirt: 14 }));
    }
    add("arena-ridge", "arena", [(a[0] + b[0]) / 2, 130, (a[2] + b[2]) / 2], spine, {
      turn: turn + 18, low: 40, joints: [5, 6.4, 2.6, 6.5], broken: 0.75, open: 1.1, wander: 0.3, seed: 1303, cell: 0.36, fine: 1.7, story: 0.8, tiers: 20, tone: [-0.45, 0.0],
      cuts: [keepWay(a, b, 4, 7), ramp([a[0], a[1] - FLOOR, a[2]], [b[0], b[1] - FLOOR, b[2]], 1.5, 5)],
    });
  }

  // ---- 任务殿 ----
  {
    const p = plan("mission");
    const o = p.at(0, 0);
    add("mission-rock", "mission", [o[0], p.y, o[1]], [
      p.rock(0, 0, [30, 34], 0.6, { r: 17, soil: "mission-ground", crown: 1.5, dome: 7, tops: 3, sides: 3, skirt: 8 }),
      p.rock(0, -53, [9, 6], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(48, -12, [7, 3], 0.2, { r: 3.6, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(-52, 41, [6, 6], 31, { r: 5, turn: 20, crown: 6, dome: 7, tops: 12, sides: 3, gully: 9, skirt: 9 }),
      p.rock(-58, 34, [3, 4], 20, { r: 4, turn: 50, crown: 7, dome: 6, tops: 9, sides: 2.4, gully: 5, skirt: 10 }),
      p.rock(-40, 55, [5, 5], 17, { r: 6, turn: -30, crown: 15, dome: 9, tops: 10, sides: 3, gully: 8, skirt: 9 }),
      p.rock(-52, 14, [3, 6], 8, { r: 5, turn: -8, crown: 5, dome: 6, tops: 6, sides: 2, skirt: 8 }),
      p.rock(50, 47, [5, 5], 20, { r: 6, turn: 44, crown: 16, dome: 8, tops: 10, sides: 2.5, gully: 7, skirt: 8 }),
      p.rock(-50, -28, [2, 4], 3, { r: 4, turn: 14, crown: 2.4, dome: 4, tops: 3, sides: 1.5, skirt: 8 }),
      p.rock(14, 58, [9, 3], 5, { r: 5, turn: 4, crown: 4, dome: 5, tops: 4, sides: 2, skirt: 8 }),
      ...skirtOf(p, 58, { seed: 37, n: 9 }),
      p.rock(-44, -47, [3, 2], 3.4, { r: 3.8, turn: -36, crown: 3.4, dome: 5, tops: 3, sides: 1.4, skirt: 12 }),
      p.rock(46, -43, [2, 3], 5, { r: 3.8, turn: 34, crown: 4, dome: 5, tops: 4, sides: 1.4, skirt: 12 }),
      ...spurs(p, 57, [[-140, -8, -40, 38, 16], [148, -14, -42, 30, 14], [-82, -10, -44, 30, 13], [38, -6, -40, 34, 13]]),
    ], {
      turn: 12, low: p.low, joints: [7.2, 9.6, 3, 7.5], open: 1.15, seed: 1401, story: 1, tiers: 24, tone: [0.15, 0.0], lean: [-0.03, 0.03],
      cuts: [...p.chasms(57, [[62, 13, 3], [146, 9, 2.6], [212, 12, 2.4], [258, 15, 3.4], [300, 12, 2.2]]), p.floor(0, -0.5, [38.6, 44], { thick: 11 }), p.floor(0, -52, [10.4, 7.4]), p.floor(46, -12, [9.4, 3.2]),
        // Where the stair of the knife ridge arrives nothing stands higher than its last steps.
        p.floor(-1.2, -63.5, [4.6, 5], { up: -0.35, thick: 0 }), ramp([-98.4, 130.9, -552.8], [-104.3, 134.8, -562.8], 2.6, 0), ramp([-104.3, 134.8, -562.8], [-110.7, 139.2, -573.5], 2.8, 0)],
    });
    add("mission-ground", "mission", [o[0], p.y, o[1]], [p.rock(0, 0, [29, 34], 0, { r: 17, sides: 0 })], {
      kind: 1, broken: 0.35, low: p.y - 5, cell: 0.5, material: "soil", seed: 1402, cuts: p.laid(0, -0.5, [38.6, 44], 0.5),
    });
  }

  // ---- 藏经阁 ----
  {
    const p = plan("library");
    const o = p.at(0, 0);
    const pool = p.at(-21, -15);
    add("library-rock", "library", [o[0], p.y, o[1]], [
      p.rock(0, 0, [20, 20], 1.2, { r: 29, soil: "library-ground", crown: 1.5, dome: 8, tops: 3, sides: 3, skirt: 7 }),
      p.rock(0, -47, [5, 4], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(-45, -11, [4, 3], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(46, 23, [3, 6], 14, { r: 5, turn: -20, crown: 12, dome: 8, tops: 9, sides: 2, gully: 6, skirt: 8 }),
      p.rock(24, 45, [5, 3], 5.5, { r: 4.4, turn: 26, crown: 4, dome: 5, tops: 4, sides: 2, skirt: 8 }),
      p.rock(-38, 32, [3, 4], 6.5, { r: 4.4, turn: 44, crown: 4.5, dome: 5, tops: 5, sides: 2, skirt: 8 }),
      p.rock(42, -26, [2, 3], 2.8, { r: 3.6, turn: 30, crown: 2, dome: 4, tops: 3, sides: 1.2, skirt: 8 }),
      p.rock(-31, -33, [1.4, 2], 2.2, { r: 2.8, turn: -50, crown: 1.8, dome: 3, tops: 2, sides: 1, skirt: 8 }),
      ...skirtOf(p, 51, { seed: 41, n: 8 }),
      // The side the first stretch sees from far off (compass 128) and its two outlines.
      p.rock(52, -6, [3, 5], 6, { r: 5, turn: 24, crown: 10, dome: 8, tops: 9, sides: 2, gully: 6, skirt: 11 }),
      p.rock(46, -38, [4, 5], -7, { r: 6, turn: -36, crown: 14, dome: 9, tops: 10, sides: 2.4, gully: 7, skirt: 12 }),
      ...spurs(p, 50, [[128, -9, -42, 34, 15], [52, -4, -40, 34, 15], [-150, -10, -44, 34, 14], [-48, -8, -36, 24, 12]]),
    ], {
      turn: 33, low: p.low, joints: [6.8, 9, 3, 7.2], open: 1.2, seed: 1501, story: 1, tiers: 17, tone: [0.5, 0.05], lean: [0.045, -0.02],
      cuts: [...p.chasms(51, [[36, 9, 2.6], [98, 12, 3], [138, 8, 1.8], [205, 10, 2.8], [322, 12, 3.2]]), p.round(0, 8, 14.6), p.floor(0, -26, [3.4, 23]), p.floor(0, -46, [6.4, 4.6]), p.floor(0, -54.5, [5, 6], { up: -0.3, thick: 0 }), p.round(22.5, -10, 4.2), p.round(-24.5, 10.5, 4), p.floor(-29, -2, [16.5, 1.9], { turn: -29 }), p.floor(-4, -26.4, [6.3, 12.9]), p.round(-21, -15, 8.4, { up: -1.5 })],
    });
    add("library-ground", "library", [o[0], p.y - 0.02, o[1]], [p.rock(0, 0, [20, 20], 0, { r: 28, sides: 0 })], {
      kind: 1, broken: 0.42, low: p.y - 6, cell: 0.42, material: "soil", seed: 1502,
      cuts: [pond(pool, [7.7, 7.7], p.y - 0.35, 1.5), ...p.laid(0, 8, [13.6, 13.6], 0.4), ...p.laid(0, -26, [3, 22]), ...p.laid(-4, -26.4, [6, 12.6], 0.4), ...p.laid(22.5, -10, [3.8, 3.8]), ...p.laid(-24.5, 10.5, [3.6, 3.6]), ...Array.from({ length: 7 }, (_, i) => p.laid(-16 - i * 4.4, 5.2 - i * 2.5, [1.6, 1.6])[0])],
    });
  }

  // ---- 碑林 ----
  {
    const p = plan("steles");
    const o = p.at(0, 0);
    add("steles-rock", "steles", [o[0], p.y, o[1]], [
      p.rock(0, -2, [26, 32], 1, { r: 17, soil: "steles-ground", crown: 1.5, dome: 7, tops: 3, sides: 3, skirt: 7 }),
      p.rock(0, -52, [10, 5], 0.2, { r: 5, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(-15, 44, [6, 4], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(-46, 12, [4, 8], 9, { r: 5, turn: 6, crown: 6, dome: 7, tops: 6, sides: 2, skirt: 8 }),
      p.rock(49, 24, [4, 8], 27, { r: 6, turn: -12, crown: 22, dome: 10, tops: 13, sides: 2.5, gully: 11, skirt: 8 }),
      p.rock(24, 52, [8, 4], 10, { r: 5, turn: 12, crown: 7, dome: 7, tops: 6, sides: 2.5, skirt: 8 }),
      p.rock(47, -22, [2, 4], 3.4, { r: 4, turn: 10, crown: 2.4, dome: 4, tops: 3, sides: 1.4, skirt: 8 }),
      ...skirtOf(p, 57, { seed: 53, n: 9 }),
      // The front edge is no ruler's work either.
      p.rock(-42, -42, [2, 3.4], 3.2, { r: 3.4, turn: 40, crown: 3, dome: 5, tops: 3, sides: 1.4, skirt: 12 }),
      p.rock(43, -41, [3, 2], 4.4, { r: 3.8, turn: -30, crown: 4, dome: 5, tops: 4, sides: 1.4, skirt: 12 }),
      // Under the edge of the paving the wall has broken into steps: noses that still stand, ledges where others fell.
      ...[[-36, -50, 4.4, 5.5, 24], [-29.5, -51.5, 3, 3.6, -30], [-23.5, -53.5, 2.6, 2.4, 55], [-24, -61, 3.4, -3.5, -20], [-16.5, -59, 2.6, -1.2, 40], [-28, -66, 3.6, -14, 10], [-11, -65, 3, -9, -35], [11.5, -61, 2.8, -2.2, 15], [17.5, -61, 2.8, -4.5, -28], [22, -60, 2.4, -1.6, 20], [25, -64, 3.4, -7.5, 35], [33, -57, 4.2, -1.5, -12], [15, -68, 3.4, -17, 5], [-20, -70, 4, -24, -15], [35, -65, 4, -19, 20]].map(([x, y, q, up, turn]) => p.rock(x, y, [q * 0.6, q * 0.3], up, { r: q * 0.7, turn, crown: 1.6, dome: 3, tops: q * 0.7, sides: 1.6, skirt: 11 })),
      p.rock(57, -8, [3, 5], 5, { r: 5, turn: 14, crown: 10, dome: 8, tops: 9, sides: 2, gully: 6, skirt: 10 }),
      ...spurs(p, 56, [[-134, -8, -40, 36, 15], [126, -7, -42, 38, 16], [84, -4, -36, 30, 13], [-66, -10, -40, 28, 12]]),
    ], {
      turn: 6, low: p.low, joints: [6.8, 9, 3, 7.4], open: 1.2, seed: 1601, story: 1, tiers: 15, tone: [-0.5, -0.04], lean: [0.02, 0.05],
      cuts: [...p.chasms(55, [[48, 12, 3], [92, 10, 2.2], [134, 13, 2.8], [224, 12, 2.4], [272, 14, 3.4], [318, 10, 2]]), p.keep(-28, -54, 30, -54, 5, 2), p.floor(0, -1.6, [30, 37.6], { thick: 11 }), p.floor(0, -48, [10.4, 9]), p.floor(-15, 41, [4, 5.4])],
    });
    add("steles-ground", "steles", [o[0], p.y, o[1]], [p.rock(0, -2, [26, 32], 0, { r: 16, sides: 0 })], {
      kind: 1, broken: 0.42, low: p.y - 6, cell: 0.45, material: "soil", seed: 1602, cuts: [...p.laid(0, -1.6, [30, 37.6], 0.4), ...p.laid(0, -48, [9.6, 8.6], 0.4)],
    });
  }

  // ---- 玉简阁 ----
  {
    const p = plan("scroll");
    const o = p.at(0, 0);
    add("scroll-rock", "scroll", [o[0], p.y, o[1]], [
      p.rock(0, 0, [19, 19], 1, { r: 25, soil: "scroll-ground", crown: 1.5, dome: 7, tops: 3, sides: 3, skirt: 7 }),
      p.rock(12, -42, [4, 4], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      // What the head of the stair leans on.
      p.rock(12, -48, [5, 2], -2.6, { r: 3, crown: 2, dome: 4, tops: 2, sides: 1, skirt: 12 }),
      p.rock(43, -3.5, [4, 3], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(-39, 17, [3, 5], 7, { r: 4.6, turn: 12, crown: 5, dome: 5, tops: 5, sides: 2, skirt: 8 }),
      p.rock(-22, 40, [5, 3], 9, { r: 5, turn: -20, crown: 6, dome: 6, tops: 6, sides: 2, skirt: 8 }),
      p.rock(35, 41, [6, 7], 18, { r: 8, turn: 40, crown: 15, dome: 13, tops: 6, sides: 2.4, gully: 3, skirt: 11 }),
      p.rock(-38, -20, [2, 3], 2.6, { r: 3.4, turn: 25, crown: 2, dome: 4, tops: 2.5, sides: 1.2, skirt: 8 }),
      ...skirtOf(p, 46, { seed: 61, n: 7 }),
      ...spurs(p, 45, [[-146, -9, -40, 34, 14], [134, -8, -42, 32, 14], [-72, -8, -40, 28, 12], [28, -5, -38, 28, 12]]),
    ], {
      turn: 40, low: p.low, joints: [8.6, 11, 3, 10], open: 1.2, seed: 1701, story: 1, tiers: 28, tone: [0.25, 0.1], lean: [-0.05, 0.02],
      cuts: [...p.chasms(45, [[44, 9, 2.6], [108, 11, 3], [147, 8, 1.8], [218, 11, 2.6], [268, 10, 3.2], [316, 9, 2]]), keepWall([p.at(34, 40)[0], p.y + 10, p.at(34, 40)[1]], [9, 14, 9], 8, 0.3), p.floor(0, 2.5, [27.6, 22.1], { thick: 10 }), p.floor(12, -32, [4.6, 14.5]), p.round(12, 29.5, 8.4), p.floor(37, -3.5, [10, 2.8])],
    });
    add("scroll-ground", "scroll", [o[0], p.y, o[1]], [p.rock(0, 0, [19, 19], 0, { r: 24, sides: 0 })], {
      kind: 1, broken: 0.42, low: p.y - 6, cell: 0.42, material: "soil", seed: 1702, cuts: [...p.laid(0, 2.5, [27, 21.6], 0.4), ...p.laid(12, -32, [4, 14]), ...p.laid(12, 29.5, [7.6, 7.6]), ...p.laid(37, -3.5, [9.6, 2.4])],
    });
  }

  // ---- 护宗大阵 ----
  {
    const p = plan("formation");
    const o = p.at(0, 0);
    add("formation-rock", "formation", [o[0], p.y, o[1]], [
      p.rock(0, 0, [24, 24], 0.9, { r: 36, crown: 2.2, dome: 8, tops: 3.4, sides: 3, skirt: 7 }),
      p.rock(0, -58, [7, 4], 0.2, { r: 5, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(0, 58, [5, 4], 0.2, { r: 5, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      // Seen from straight above the rim is a broken crown of rock, not a circle.
      p.rock(-50, 40, [5, 8], 23, { r: 6, turn: -40, crown: 19, dome: 9, tops: 12, sides: 3, gully: 9, skirt: 9 }),
      p.rock(-61, 4, [3, 7], 6, { r: 5, turn: 4, crown: 4, dome: 6, tops: 5, sides: 2, skirt: 9 }),
      p.rock(60, 26, [4, 6], 16, { r: 5, turn: -24, crown: 14, dome: 8, tops: 9, sides: 2, gully: 6, skirt: 9 }),
      p.rock(48, -40, [4, 6], 4, { r: 5, turn: 40, crown: 3, dome: 5, tops: 4, sides: 2, skirt: 9 }),
      p.rock(-44, -42, [3, 5], 3, { r: 4.6, turn: -44, crown: 2.4, dome: 5, tops: 3, sides: 2, skirt: 9 }),
      p.rock(26, 59, [6, 3], 7, { r: 5, turn: -20, crown: 5, dome: 6, tops: 5, sides: 2, skirt: 9 }),
      ...skirtOf(p, 63, { seed: 71, n: 11 }),
      ...spurs(p, 62, [[-128, -7, -38, 38, 16], [138, -8, -40, 38, 17], [-60, -8, -38, 32, 13], [72, -8, -42, 34, 14], [22, -9, -30, 26, 12]]),
    ], {
      turn: 25, low: p.low, joints: [7.4, 9.8, 3, 7.6], open: 1.2, seed: 1801, cell: 0.45, fine: 0.7, story: 1, tiers: 21, tone: [0.0, 0.04], lean: [0.03, 0.03],
      cuts: [...p.chasms(61, [[28, 9, 2.8], [73, 12, 3.4], [121, 10, 2.2], [156, 8, 2.8], [204, 9, 2.4], [241, 13, 3.6], [287, 10, 2.2], [334, 9, 2.6]]), p.round(0, 0, 51.5, { thick: 12 }), p.floor(0, -57, [11.5, 6.6]), p.floor(0, 57, [6, 6.6])],
    });
  }

  // ---- 洞府: a lawn under a hollow dark cliff ----
  {
    const p = plan("abode");
    const o = p.at(0, 0);
    // The face stands on a circle of 66 m, 28 m behind the middle.
    const deep = 19;
    const roll = dice(2020);
    const wallAt = (deg, r) => [Math.sin(rad(deg)) * r, -38 + Math.cos(rad(deg)) * r];
    const wall = [];
    for (const [deg, half, up] of [[-41, 7, 43], [-29, 7.5, 57], [-17, 7.5, 68], [-5.5, 7, 60], [4.5, 5, 54], [23.5, 6.5, 57], [34, 7, 45], [44, 6, 30]]) {
      const [x, y] = wallAt(deg, 66 + deep * 0.62);
      wall.push(p.rock(x, y, [half, deep * 0.62 - 4.4], up, { r: 4.4, turn: deg, crown: 11 + 6 * roll(), dome: 11, tops: 9, sides: 2.4, gully: 5, skirt: 3 }));
    }
    const fall = [15, 27];
    const g = [197.2, 259, -1361.8];
    const letters = [178.8, 279.8, -1369.2];
    const toward = ([x, , z]) => {
      // Out of the cliff, towards the middle the hollow turns round.
      const c = p.at(0, -38);
      return Math.atan2(c[1] - z, c[0] - x);
    };
    const lip = L.FALL.lip;
    const poolAt = [L.FALL.pool[0], L.FALL.pool[2]];
    add("abode-rock", "abode", [o[0], p.y, o[1]], [
      p.rock(0, -4, [20, 18], 1, { r: 28, soil: "abode-ground", crown: 1.5, dome: 8, tops: 3, sides: 3, skirt: 7 }),
      p.rock(-8, -51, [5, 4], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      p.rock(-52, 0, [4, 3], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      ...wall,
      // Behind the notch: the bed the stream comes down.
      p.rock(fall[0], 45, [5, 10], 47.5, { r: 4, crown: 1, dome: 6, tops: 2, sides: 1.5, skirt: 3 }),
      p.rock(-31, 52, [5, 4], 86, { r: 5, turn: 25, crown: 28, dome: 10, tops: 14, sides: 3, gully: 8, skirt: 8 }),
      p.rock(31, 48, [4, 4], 74, { r: 5, turn: -30, crown: 24, dome: 9, tops: 12, sides: 3, gully: 7, skirt: 8 }),
      p.rock(2, 62, [10, 5], 78, { r: 7, turn: 8, crown: 24, dome: 11, tops: 14, sides: 3, gully: 9, skirt: 8 }),
      p.rock(-48, 26, [4, 5], 24, { r: 5, turn: 36, crown: 12, dome: 8, tops: 9, sides: 2.4, skirt: 8 }),
      p.rock(-36, -26, [1.6, 2.4], 2.4, { r: 3, turn: 25, crown: 2, dome: 4, tops: 2, sides: 1.2, skirt: 8 }),
      p.rock(36, 2, [2, 3], 4.4, { r: 3.2, turn: -30, crown: 3, dome: 4, tops: 3, sides: 1.4, skirt: 8 }),
      ...skirtOf(p, 50, { seed: 83, n: 9, skip: [[300, 360], [0, 60]] }),
      ...spurs(p, 49, [[128, -7, -44, 34, 15], [-140, -8, -44, 32, 14], [84, 2, -40, 30, 14]]),
    ], {
      turn: 48, low: p.low, joints: [6.2, 8.4, 3, 7.4], open: 1.35, broken: 0.85, seed: 1905, cell: 0.4, story: 0.9, tiers: 27, tone: [-0.35, -0.1],
      cuts: [
        ...p.chasms(49, [[96, 11, 3], [139, 9, 2.4], [214, 12, 3], [236, 9, 2]]),
        // The face people have built against, from the stair on the left to the fall.
        // Under the letters and their scaffold, round the gate and the balcony, and beside the fall. Left of that and over it
        // the wall is as wild as any.
        keepWall([p.at(-28, 23)[0], 271, p.at(-28, 23)[1]], [5.5, 21, 5.5], 5), keepWall([p.at(-3, 24)[0], 261, p.at(-3, 24)[1]], [14, 12, 14], 6), keepWall([p.at(16, 28)[0], 274, p.at(16, 28)[1]], [7, 26, 7], 6),
        p.floor(-8, -47, [4, 8]), p.floor(-49, 0, [7.4, 3]),
        // The stream's notch: its floor is the lip, and under it the wall stands back so that the water falls free.
        slot([lip[0], lip[1] - 0.8, lip[2]], toward(lip), 3.9, 9, 30, 0.03),
        flat([lip[0], 272, lip[2]], toward(lip), [7.5, 23.4], 3),
        flat(letters, toward(letters), [2.7, 9.3], 1.6),
        flat([g[0], g[1], g[2]], toward(g), [4.9, 4.9], 1.8),
        hole(g, toward(g), 3.3, 4, 9),
      ],
    });
    add("abode-ground", "abode", [o[0], p.y, o[1]], [p.rock(0, -6, [20, 17], 0, { r: 27, sides: 0 })], {
      kind: 1, broken: 0.5, low: p.y - 6, cell: 0.42, material: "soil", seed: 1906,
      cuts: [pond(poolAt, [10.4, 10.4], L.FALL.pool[1], 1.6), ...p.laid(-8, -47, [3.6, 7.6])],
    });
  }

  // ---- 望月台 ----
  {
    const p = plan("summit");
    const o = p.at(0, 0);
    add("summit-rock", "summit", [o[0], p.y, o[1]], [
      p.rock(0, 0, [15, 15], 0.4, { r: 26, crown: 2.6, dome: 7, tops: 3.4, sides: 3, skirt: 8 }),
      p.rock(0, -40, [5, 4], 0.2, { r: 4, crown: 1.5, dome: 4, tops: 3, sides: 1.5, skirt: 9 }),
      // What is left of a crag at the rim: it stood black before the pavilion at the hold, so it ends under the paving.
      p.rock(-37.2, -25.2, [0.8, 0.9], -2.2, { r: 2.4, turn: 20, crown: 1.6, dome: 3, tops: 1, sides: 0.8, skirt: 16 }),
      p.rock(-41.5, -20, [0.8, 1.4], -7, { r: 2.2, turn: -30, crown: 2, dome: 3, tops: 2.5, sides: 1, skirt: 12 }),
      p.rock(25.5, 31, [2.4, 3], 2.4, { r: 3.4, turn: -40, crown: 2, dome: 4, tops: 2.4, sides: 1.2, skirt: 9 }),
      p.rock(-8, 43, [6, 1.6], 1.8, { r: 3, turn: 6, crown: 2, dome: 4, tops: 3, sides: 1.4, skirt: 9 }),
      // Spires grown together with it: they step down towards the abode, one stands over the rim behind the pavilion.
      p.rock(-46, 12, [2.4, 4], 11, { r: 5, turn: 8, crown: 13, dome: 8, tops: 5, sides: 2, gully: 4, skirt: 9 }),
      p.rock(-52, -6, [3, 4], -9, { r: 5.4, turn: -20, crown: 12, dome: 8, tops: 6, sides: 2, gully: 4, skirt: 9 }),
      p.rock(-34, 38, [3, 3], 4, { r: 5, turn: 40, crown: 11, dome: 8, tops: 5, sides: 2, gully: 3, skirt: 9 }),
      p.rock(47, 14, [3, 5], -6, { r: 5, turn: -10, crown: 13, dome: 8, tops: 6, sides: 2, gully: 4, skirt: 10 }),
      p.rock(44, -26, [3, 4], -15, { r: 6, turn: 30, crown: 14, dome: 9, tops: 7, sides: 2, gully: 5, skirt: 11 }),
      p.rock(24, -48, [4, 3], -24, { r: 6, turn: -20, crown: 14, dome: 9, tops: 7, sides: 2, skirt: 12 }),
      p.rock(-24, -47, [4, 3], -12, { r: 5.4, turn: 24, crown: 13, dome: 9, tops: 7, sides: 2, gully: 4, skirt: 11 }),
      ...skirtOf(p, 43, { seed: 97, n: 10 }),
    ], {
      turn: 15, low: p.low, joints: [6.4, 8.6, 3, 7.4], open: 1.25, broken: 0.85, seed: 2001, fine: 0.8, story: 0.9, tiers: 34, tone: [-0.35, 0.1], lean: [-0.03, 0.02],
      // Nothing between the hold and the lit foot of the pavilion.
      cuts: [...p.chasms(41, [[18, 7, 2.2], [66, 9, 2.8], [117, 8, 2], [162, 7, 2.4], [221, 9, 2.6], [252, 7, 1.8], [305, 9, 2.8], [342, 7, 1.8]]), ...[[-43.6, -21.8], [-38.3, -19.2], [-34.6, -20.6]].map(([x, y]) => cut(4, [p.y - 1.3], [...p.at(x, y), 2.7, 2.7])), p.keep(-37, 17, -27, 31, 4, 10), p.round(0, 0, 39.4, { thick: 11 }), p.floor(0, -40, [4.6, 5])],
    });
  }
  return list;
}

/** The volcano's seams: way (0 = towards the library's hold, plus = to the right), where they end, half their width, depth. */
export const LAVA = [[-0.35, 104, 2.3, 4.5], [-0.98, 74, 1.7, 3.8], [0.16, 58, 1.5, 3.6], [-1.75, 88, 1.7, 3.8]];
/** 冰火島: one mountain, two natures. Lava seams and the crater on the left, a glacier on the right, seen from the library. */
export function islandBodies() {
  const [cx, , cz] = L.ICE_FIRE.center;
  // From the library's hold: away, and to the right.
  const from = [41, -732];
  const far = Math.hypot(cx - from[0], cz - from[1]);
  const away = [(cx - from[0]) / far, (cz - from[1]) / far];
  const right = [-away[1], away[0]];
  const at = (x, y) => [cx + right[0] * x + away[0] * y, cz + right[1] * x + away[1] * y];
  const turn = (Math.atan2(right[1], right[0]) * 180) / Math.PI;
  const [mx, mz] = at(-20, 4);
  const range = [L.SHOWS_FROM.icefire, 65535];
  const o = { turn, low: 92, cell: 0.9, facets: 0, fine: 0.8 };
  return [
    { ...body("icefire-fire", [mx, 302, mz], [], {
      ...o, kind: 4, seed: 2101, material: "basalt", span: [[mx - 178, 92, mz - 178], [mx + 178, 314, mz + 178]],
      cuts: LAVA.map(([a, long, wide, deep]) => cut(13, [long, wide, deep], [mx, 0, mz], [-away[0] * Math.cos(a) + right[0] * Math.sin(a), -away[1] * Math.cos(a) + right[1] * Math.sin(a), 11])),
    }), stop: "range-icefire", range, ghost: true },
    { ...body("icefire-ice", [mx, 302, mz], [], { ...o, kind: 5, seed: 2102, material: "marble", span: [[mx - 60, 92, mz - 100], [mx + 175, 300, mz + 175]] }), stop: "range-icefire", range, ghost: true },
  ];
}

/** Ribbons of lava that lie in the volcano's seams, draped over its finished mesh: crusted over here and there. */
export function lavaRibbons(b, mesh) {
  const { P, I } = mesh;
  const [lo, hi] = b.span;
  const step = 0.6;
  const w = Math.ceil((hi[0] - lo[0]) / step);
  const h = Math.ceil((hi[2] - lo[2]) / step);
  const land = new Float32Array(w * h).fill(-1);
  for (let t = 0; t < I.length; t += 3) {
    const [a, c, d] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const X = [a, c, d].map((k) => (P[k] - lo[0]) / step);
    const Z = [a, c, d].map((k) => (P[k + 2] - lo[2]) / step);
    const area = (X[1] - X[0]) * (Z[2] - Z[0]) - (Z[1] - Z[0]) * (X[2] - X[0]);
    if (Math.abs(area) < 1e-9) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(...Z))); j <= Math.min(h - 1, Math.max(...Z)); j++)
      for (let i = Math.max(0, Math.ceil(Math.min(...X))); i <= Math.min(w - 1, Math.max(...X)); i++) {
        const u = ((X[1] - i) * (Z[2] - j) - (Z[1] - j) * (X[2] - i)) / area;
        const v = ((X[2] - i) * (Z[0] - j) - (Z[2] - j) * (X[0] - i)) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        land[j * w + i] = Math.max(land[j * w + i], u * P[a + 1] + v * P[c + 1] + (1 - u - v) * P[d + 1]);
      }
  }
  const top = (x, z) => land[Math.round((z - lo[2]) / step) * w + Math.round((x - lo[0]) / step)];
  const smooth = (a, e, x) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (x - a) / (e - a))));
  const pos = [];
  const idx = [];
  const heat = [];
  b.cuts.filter((c) => c.kind === 13).forEach((c, k) => {
    const [mx, , mz] = c.a;
    const [dx, dz] = c.b;
    let before = -1;
    for (let to = 13; to < c.p[0]; to += 1.6) {
      const stray = (5 * Math.sin(to * 0.055 + k * 1.7) + 2.6 * Math.sin(to * 0.13 + k * 2.9 + 1)) * smooth(11, 36, to);
      const crust = Math.sin(to * 0.31 + k * 5) + Math.sin(to * 0.117 + k * 2.2) + 0.7 * Math.sin(to * 0.73 + k);
      const half = c.p[1] * (0.34 + 0.52 * smooth(-1.1, 1.2, crust)) * (1 - 0.75 * (to / c.p[0]) ** 2) * (crust < -1.25 ? 0 : 1);
      if (half <= 0.12) {
        before = -1;
        continue;
      }
      const mid = [mx + dx * to + dz * stray, mz + dz * to - dx * stray];
      let y = Infinity;
      for (const o of [-0.35, 0, 0.35]) y = Math.min(y, top(mid[0] - dz * o * half, mid[1] + dx * o * half));
      const at = pos.length / 3;
      for (const o of [-1, 0, 1]) {
        const p = [mid[0] - dz * o * half, mid[1] + dx * o * half];
        pos.push(p[0], y + 0.5 + (o ? 0 : 0.25), p[1]);
        heat.push(0.16 + 0.24 * (1 - to / c.p[0]) + (o ? 0 : 0.08));
      }
      if (before >= 0) for (const o of [0, 1]) idx.push(before + o, at + o, before + o + 1, before + o + 1, at + o, at + o + 1);
      before = at;
    }
  });
  // Its face has to look up.
  for (let t = 0; t < idx.length; t += 3) {
    const [a, c, d] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    if ((pos[c + 2] - pos[a + 2]) * (pos[d] - pos[a]) - (pos[c] - pos[a]) * (pos[d + 2] - pos[a + 2]) < 0) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  }
  const N = new Float32Array(pos.length);
  for (let i = 1; i < N.length; i += 3) N[i] = 1;
  return { mesh: { P: Float32Array.from(pos), N, I: Uint32Array.from(idx) }, heat };
}
