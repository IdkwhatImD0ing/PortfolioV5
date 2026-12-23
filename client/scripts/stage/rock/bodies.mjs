// Every mountain of the stretch: where it stands, how it is broken, and what people cut into it.
// Heights and places come from src/stage/scene/layout.ts; this file only adds how the stone is built.
import path from "node:path";
import { pathToFileURL } from "node:url";

const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const rad = (d) => (d * Math.PI) / 180;

/** A rounded box seen from above. half = half its sides before rounding, turn = degrees from +x. */
export const mass = (at, half, top, o = {}) => ({
  at,
  half,
  turn: o.turn ?? 0,
  radius: o.r ?? 4,
  /** metres the foot spreads for every 100 m down */
  skirt: o.skirt ?? 9,
  top,
  top2: o.top2 ?? top,
  crown: o.crown ?? 3,
  /** how much the tops and the sides of its columns differ, metres */
  tops: o.tops ?? 14,
  sides: o.sides ?? 4,
  /** how far in from the edge the crown starts to drop */
  dome: o.dome ?? 14,
  /** the soil that lies on it */
  soil: o.soil,
  /** how deep two gullies cut across it, metres */
  gully: o.gully ?? 0,
});
/** A ridge between two points of the plan, sloping from one height to the other. */
const wall = (a, b, ya, yb, thick, o = {}) => {
  const d = [b[0] - a[0], b[1] - a[1]];
  return mass([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [Math.hypot(...d) / 2, Math.max(0.1, thick - 3)], ya, { r: 3, ...o, top2: yb, turn: (Math.atan2(d[1], d[0]) * 180) / Math.PI });
};
export const seat = (at, half, y, o = {}) => ({ kind: 1, p: [y, 0, 0], a: [...at, ...half], b: [Math.cos(rad(o.turn ?? 0)), Math.sin(rad(o.turn ?? 0)), o.r ?? 0.5, o.thick ?? 7], c: [0, 0, 0, 0] });
const stair = (half) => ({ kind: 2, p: [half, 0, 0], a: [0, 0, 0, 0], b: [0, 0, 0, 0], c: [0, 0, 0, 0] });
const face = (center, half, feather) => ({ kind: 3, p: [0, 0, 0], a: [...center, 0], b: [...half, feather, 0], c: [0, 0, 0, 0] });
const air = (at, half, from) => ({ kind: 4, p: [from, 0, 0], a: [...at, ...half], b: [0, 0, 0, 0], c: [0, 0, 0, 0] });
const pond = (at, half, level, depth) => ({ kind: 10, p: [level, depth, 0], a: [...at, ...half], b: [0, 0, 0, 0], c: [0, 0, 0, 0] });
const under = (at, half, y, soft) => ({ kind: 11, p: [y, soft, 0], a: [...at, ...half], b: [0, 0, 0, 0], c: [0, 0, 0, 0] });

const peak = (id) => L.PEAKS.find((p) => p.id === id);
const C = L.COURT;
const T = L.TERRACE;

/** Numbers that come out the same every run. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One free-standing peak: a main tower split by gullies, lower heads grown together with it. */
export function tower(id, [x, z], r, top, foot, o = {}) {
  const roll = dice(o.seed ?? id.length * 977 + Math.round(x * 7 + z * 13));
  const turn = o.turn ?? roll() * 90;
  const long = o.long ?? 0.25 + roll() * 0.35;
  // The tallest head stands off the middle; a gully parts it from one or two lower ones.
  const way = o.way ?? roll() * 6.28;
  const at = (a, d) => [x + Math.cos(a) * d, z + Math.sin(a) * d];
  const head = (p, q, y) => mass(p, [q * long, q * 0.12], y, { r: q * 0.62, turn: turn + (roll() - 0.5) * 40, crown: q * 2.1, dome: q * 0.95, tops: q * 1.1, sides: q * 0.2, skirt: o.skirt ?? 9, gully: q * (0.5 + 0.8 * roll()) });
  const masses = [head(at(way, r * 0.2), r * 0.82, top), head(at(way + 2.4 + roll(), r * 0.62), r * (0.42 + 0.16 * roll()), top - r * (0.7 + 0.9 * roll()))];
  if (roll() < 0.7) masses.push(head(at(way - 1.9 - roll(), r * 0.72), r * (0.3 + 0.14 * roll()), top - r * (1.3 + 1.6 * roll())));
  const n = o.around ?? 4;
  const start = roll() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = start + (i / n) * 6.28 + (roll() - 0.5) * 0.9;
    const d = r * (0.75 + 0.45 * roll());
    const q = r * (0.2 + 0.24 * roll());
    const y = top - (top - Math.max(foot, 0)) * (0.10 + 0.55 * roll() ** 1.2);
    masses.push(mass([x + Math.cos(a) * d, z + Math.sin(a) * d], [q * 0.4, q * 0.2], y, { r: q * 0.8, turn: roll() * 180, crown: q * 1.4, dome: q, tops: q * 1.5, sides: q * 0.35, skirt: 10 }));
  }
  return body(id, [x, top, z], masses, { low: foot, turn, lean: [(roll() - 0.5) * 0.13, (roll() - 0.5) * 0.13], ...o });
}

export function body(id, origin, masses, o = {}) {
  return {
    id,
    origin,
    masses,
    cuts: o.cuts ?? [],
    kind: o.kind ?? 0,
    turn: o.turn ?? 0,
    lean: o.lean ?? [0, 0],
    shear: o.shear ?? 0.18,
    /** how far joints lie apart: upright set u, upright set v, spare, beds */
    joints: o.joints ?? [6.4, 8.8, 2.9, 7.5],
    wander: o.wander ?? 1,
    broken: o.broken ?? 0.75,
    warp: o.warp ?? 1,
    open: o.open ?? 1,
    facets: o.facets ?? 1,
    scale: o.scale ?? 1,
    follow: o.follow ?? 0.35,
    seed: o.seed ?? [...id].reduce((s, c) => (Math.imul(s, 31) + c.charCodeAt(0)) >>> 0, 7),
    /** lowest point worth making */
    low: o.low ?? -50,
    cell: o.cell ?? 0.5,
    material: o.material ?? "cliff",
    ground: o.kind === 1,
    /** share of the allowed error it gets */
    fine: o.fine ?? (o.kind === 1 ? 0.4 : o.group === "far" ? 2.2 : 1),
    group: o.group ?? "near",
    /** last frame of the flight it stands at */
    until: o.until,
    /** the box it fits in, where its masses do not say so */
    ...(o.span ? { span: o.span } : {}),
    /** how much of the great story its walls tell (field.wgsl), how high its tiers are, the colour of its stone */
    ...(o.story ? { story: o.story, tiers: o.tiers ?? 26, tone: o.tone ?? [0, 0] } : {}),
  };
}

export function allBodies() {
  const list = [];

  // The gate's own peak: a flat top for the court, sheer on three sides, and the ridge that carries the stair.
  const at = (z) => {
    const p = L.STAIR.profile;
    if (z >= p[0][0]) return p[0][1] - (z - p[0][0]) * 0.8;
    for (let i = 1; i < p.length; i++) if (z >= p[i][0]) return p[i][1] + ((p[i - 1][1] - p[i][1]) * (z - p[i][0])) / (p[i - 1][0] - p[i][0]);
    return 40;
  };
  const spine = [];
  for (const [a, b, half, over] of [[44, 62, 25, 3.2], [62, 82, 23, 2.4], [82, 104, 21, 1.5], [104, 128, 19, 0.5], [128, 160, 17, -2]]) spine.push(wall([0, a], [0, b], at(a) + over, at(b) + over, half, { skirt: 12, crown: 1.5, tops: 9, sides: 4 }));
  const flank = [
    // [x, z, radius, height over the stair]
    [-19, 57, 6, 7.5], [20, 60, 6.5, 5.5], [-16.5, 72, 5, 8.5], [17, 78, 5.5, 9.5], [-20, 88, 7, 6.5], [18.5, 95, 6, 8], [-16.5, 104, 5, 9], [19, 114, 6.5, 6], [-19, 121, 6, 6], [16, 131, 5, 7],
  ].map(([x, z, r, over]) => mass([x, z], [r * 0.4, r * 0.25], at(z) + over, { r: r * 0.7, turn: x * 7 + z, crown: 2, tops: 6, sides: 2, skirt: 9 }));
  list.push(
    body("gate", [0, 40, 0], [
      mass([0, 2], [31, 40], 41, { r: 5, soil: "court-ground", crown: 0, tops: 1.2, sides: 1.2, skirt: 9 }),
      ...spine,
      ...flank,
      // Rock that stands proud of the court on its sides.
      mass([-35.5, 24], [2, 4], 45.5, { r: 3.5, turn: 70, crown: 2, tops: 4, sides: 2, skirt: 8 }),
      mass([-36, -8], [1.5, 3], 42, { r: 3.2, turn: 100, crown: 2, tops: 3, sides: 2, skirt: 8 }),
      mass([-33, -34], [2, 1.5], 42.4, { r: 3.2, turn: 20, crown: 2, tops: 3, sides: 2, skirt: 8 }),
      mass([37, 28], [2, 5], 48, { r: 4, turn: 80, crown: 2.5, tops: 5, sides: 2, skirt: 8 }),
      mass([36, -4], [2, 3], 46, { r: 4, turn: 110, crown: 2.5, tops: 5, sides: 2, skirt: 8 }),
      mass([33, -33], [3, 2], 50, { r: 4, turn: 30, crown: 3, tops: 6, sides: 2, skirt: 8 }),
      // Buttresses that step down into the cloud.
      mass([-40, 40], [3, 3], 29, { r: 5, turn: 15, tops: 12, sides: 3 }),
      mass([42, 8], [3, 4], 25, { r: 5, turn: 15, tops: 12, sides: 3 }),
      mass([-42, -22], [3, 4], 21, { r: 5, turn: 40, tops: 12, sides: 3 }),
      mass([16, -47], [6, 2], 24, { r: 4, turn: 10, tops: 12, sides: 3 }),
      mass([-12, -46], [5, 2], 30, { r: 3, turn: -10, tops: 10, sides: 2 }),
    ], {
      turn: 11, low: -45, cell: 0.26, fine: 1.2, broken: 0.85, lean: [0, 0],
      cuts: [seat([0, 2.5], [27.6, 43.2], C.y - 0.45, { r: 1, thick: 30 }), stair(L.STAIR.halfWidth + 0.35), air([0, 0], [27, 45], C.y - 0.4)],
    }),
  );
  list.push(
    body("court-ground", [0, 40.05, 0], [mass([0, 2], [32, 41], 40, { r: 5, sides: 0, skirt: 9 })], {
      kind: 1, broken: 0.42, low: 36, cell: 0.42, material: "soil",
      cuts: [under([0, 2.5], [27.2, 42.8], C.y - 1.1, 0.9)],
    }),
  );

  const g1 = peak("guardian-left");
  const g2 = peak("guardian-right");
  list.push(tower("guardian-left", g1.at, g1.radius, g1.top, -45, { cell: 0.5, seed: 5, broken: 0.7, fine: 1.25 }));
  list.push(tower("guardian-right", g2.at, g2.radius, g2.top, -45, { cell: 0.5, seed: 29, broken: 0.75, around: 5, fine: 1.3 }));

  // The needle.
  const N = L.NEEDLE;
  list.push(
    body("needle", N.top, [], {
      kind: 2, low: -60, cell: 0.27, lean: [0.05, 0.035], joints: [9, 9, 3, 6.2], seed: 61,
      cuts: [seat([N.top[0], N.top[2]], [5.4, 5.4], N.top[1] - 0.45, { r: 5.2, thick: 2.2 })],
    }),
  );

  // The terrace: a broad uneven summit that ends in a cliff over the gorge. It keeps back from the needle: seen
  // from the flight its right edge stays left of the pavilion, so there is only air and cloud behind the needle.
  const t = T.center;
  // The prow points down the bridge's second arch.
  const [land, from] = [L.BRIDGE[2], L.BRIDGE[1]];
  const run = Math.hypot(land[0] - from[0], land[2] - from[2]);
  const into = [(land[0] - from[0]) / run, (land[2] - from[2]) / run];
  const inland = (d) => [land[0] + into[0] * d, land[2] + into[1] * d];
  const along = (Math.atan2(into[1], into[0]) * 180) / Math.PI;
  list.push(
    body("terrace", [t[0], 70, t[2]], [
      mass([-103.5, -190], [27, 27], 72, { r: 13, turn: 8, soil: "terrace-ground", crown: 2.5, dome: 6, tops: 5, sides: 2, skirt: 10 }),
      // Under the blossom tree, which stands near the far rim.
      mass([L.BLOSSOM[0] - 1, L.BLOSSOM[2] - 1], [12, 11], 71.5, { r: 6, soil: "terrace-ground", crown: 0, tops: 2, sides: 1.4, skirt: 10 }),
      mass(inland(9), [10, 3.4], 71, { r: 3.4, turn: along, soil: "terrace-ground", crown: 0, tops: 1.6, sides: 0.8, skirt: 8 }),
      // Outcrops on the summit and round its rim. Low on the left: the morning sun comes over them to the bridge
      // and the pond (compass -47 to -43, 5 to 10 degrees high).
      mass([-132, -164], [5, 3], 73.4, { r: 5, turn: 60, crown: 2, tops: 4, sides: 3, skirt: 8 }),
      mass([-142, -188], [6, 4], 76, { r: 6, turn: 95, crown: 2, tops: 4, sides: 3, skirt: 8 }),
      mass([-134, -222], [7, 4], 74.6, { r: 6, turn: 130, crown: 2, tops: 4, sides: 3, skirt: 8 }),
      mass([-112, -238], [7, 3], 74, { r: 4, turn: 165, crown: 2, tops: 4, sides: 3, skirt: 8 }),
      mass([-81, -236], [5, 2.5], 74.5, { r: 4, turn: 10, crown: 2, tops: 5, sides: 2, skirt: 8 }),
      mass([-114, -153], [5, 2.5], 74.5, { r: 4.4, turn: 15, crown: 4, dome: 6, tops: 5, sides: 2, skirt: 8 }),
      mass([-127, -153], [4, 3], 74, { r: 4.6, turn: 50, crown: 5, dome: 6, tops: 7, sides: 2, skirt: 8 }),
      mass([-66, -177], [1.5, 4], 75, { r: 3, turn: 80, crown: 4, dome: 5, tops: 4, sides: 1.5, skirt: 8 }),
      // Buttresses of the front cliff, stepping down.
      mass(inland(5), [4.5, 4], 67, { r: 3.6, turn: along, crown: 1, dome: 4, tops: 1, sides: 2, skirt: 13 }),
      mass([-84, -145], [5, 3], 57, { r: 4, turn: 12, tops: 14, sides: 3 }),
      mass([-108, -146], [7, 3], 46, { r: 5, turn: -10, tops: 18, sides: 3 }),
      mass([-129, -147], [5, 4], 52, { r: 5, turn: 40, tops: 16, sides: 3 }),
      mass([-63, -186], [3, 3], 43, { r: 3.5, turn: 70, tops: 14, sides: 2, skirt: 7 }),
    ], {
      turn: 24, low: -45, cell: 0.36, broken: 0.95, open: 1.8, joints: [7.5, 10, 3.1, 7.5],
      cuts: [seat(inland(3.4), [5, 6], 69.1, { turn: along, r: 1, thick: 9 })],
    }),
  );
  list.push(
    body("terrace-ground", [t[0], 70, t[2]], [
      mass([-103.5, -190], [25, 25], 70, { r: 13, turn: 8, sides: 0, skirt: 10 }),
      mass([L.BLOSSOM[0] - 1, L.BLOSSOM[2] - 1], [11, 10], 70, { r: 6, sides: 0, skirt: 10 }),
      mass(inland(11), [9, 3], 70, { r: 3, turn: along, sides: 0, skirt: 8 }),
    ], {
      kind: 1, broken: 0.6, low: 63, cell: 0.45, material: "soil",
      cuts: [pond([L.POND.center[0], L.POND.center[2]], [L.POND.size[0] / 2, L.POND.size[1] / 2], L.POND.center[1], 1.5), under(inland(4), [6, 6], 69.35, 6), under([L.MIRROR[0], L.MIRROR[2]], [6, 6], 69.8, 5), under([L.BLOSSOM[0], L.BLOSSOM[2]], [2, 2], 69.9, 5)],
    }),
  );

  // The ridge the cloud pours over, and the tower it leans on.
  const R = L.POUR_RIDGE;
  const ridge = [];
  // It grows out of the terrace, and stays under the cloud right from there: what the needle has at its back pours.
  const crest = (i) => Math.min(R[i][1] + 1.5, i < 2 ? 62.5 - i * 1.5 : 1e3);
  ridge.push(wall([-68, -200], [R[0][0], R[0][2]], 68, crest(0), 8, { skirt: 9, crown: 1.5, dome: 5, tops: 3.5, sides: 1.5 }));
  for (let i = 0; i < R.length - 1; i++) ridge.push(wall([R[i][0], R[i][2]], [R[i + 1][0], R[i + 1][2]], crest(i), crest(i + 1), 9, { skirt: i ? 16 : 10, crown: 1.5, dome: 5, tops: 5, sides: 2 }));
  const rt = peak("ridge-tower");
  list.push(
    body("pour-ridge", [-10, 60, -221], [
      ...ridge,
      mass([-31, -205], [4, 2], 34, { r: 3, turn: 20, tops: 14, skirt: 8 }),
      mass([6, -217], [6, 3], 40, { r: 5, turn: -15, tops: 16 }),
      mass([24, -224], [5, 4], 58, { r: 5, turn: 10, tops: 16 }),
    ], { turn: -20, low: -45, cell: 0.5, broken: 0.85, open: 1.4, wander: 0.3 }),
  );
  list.push(tower("ridge-tower", rt.at, rt.radius, rt.top, -45, { cell: 0.6, seed: 71, around: 6, broken: 0.7, way: Math.PI, fine: 1.3, until: L.FIRST_UNTIL }));

  // Right of the gorge.
  const s1 = peak("right-spire");
  const s2 = peak("right-spire-b");
  list.push(tower("right-spire", s1.at, s1.radius, s1.top, -45, { cell: 0.45, seed: 43, around: 6, broken: 0.75, fine: 0.72, way: Math.PI }));
  list.push(tower("right-spire-b", s2.at, s2.radius, s2.top, -45, { cell: 0.6, seed: 41, around: 4, fine: 1.35 }));
  // Its wall: lower crags from the spire back to the ridge, so the gorge has a far side.
  list.push(
    body("gorge-right", [64, 40, -175], [
      wall([72, -140], [58, -188], 44, 57, 10, { tops: 24, sides: 5, skirt: 16 }),
      wall([58, -188], [44, -232], 57, 74, 11, { tops: 26, sides: 5, skirt: 16 }),
      mass([44, -165], [5, 4], 22, { r: 6, turn: 20, tops: 18 }),
      mass([36, -200], [5, 4], 34, { r: 6, turn: 50, tops: 18 }),
      mass([50, -120], [4, 4], 12, { r: 6, turn: 80, tops: 14 }),
    ], { turn: 28, low: -45, cell: 0.65, broken: 0.8, fine: 1.4 }),
  );
  // Left of the gorge everything stays under the eye: the sun comes over it.
  list.push(
    body("gorge-left", [-120, 20, -70], [
      mass([-104, -62], [7, 5], 22, { r: 8, turn: 25, tops: 16, sides: 4, skirt: 11 }),
      mass([-128, -92], [8, 6], 38, { r: 9, turn: 50, tops: 18, sides: 5, skirt: 11 }),
      mass([-150, -128], [9, 6], 47, { r: 9, turn: 70, tops: 18, sides: 5, skirt: 11 }),
      mass([-152, -50], [8, 5], 26, { r: 9, turn: 15, tops: 16, sides: 4, skirt: 11 }),
      mass([-116, -26], [5, 4], 10, { r: 7, turn: 80, tops: 12, sides: 3 }),
    ], { turn: 34, low: -40, cell: 0.65, broken: 0.8, fine: 1.6 }),
  );

  // Nothing stands behind the terrace: the mirror needs the bright air at its back, and the pond needs the sun.

  // The group with the cliff of reflection.
  const r1 = peak("reflection");
  const F = L.REFLECTION_CLIFF;
  list.push(
    body("reflection", [r1.at[0], r1.top, r1.at[1]], [
      // Four heads with gullies between, stepping down from the second, and the slab that carries the carving.
      mass([-146, -433], [5, 4], r1.top, { r: 10, turn: 12, crown: 58, dome: 15, tops: 18, sides: 4, skirt: 9, gully: 26 }),
      mass([-135, -411], [7, 5], 121, { r: 4, turn: 0, crown: 22, dome: 9, tops: 16, sides: 2, skirt: 6 }),
      mass([-121, -434], [4, 3], 142, { r: 7, turn: 35, crown: 40, dome: 11, tops: 20, sides: 3, skirt: 8, gully: 14 }),
      mass([-168, -424], [3, 4], 132, { r: 7, turn: 60, crown: 40, dome: 10, tops: 20, sides: 3, skirt: 8, gully: 14 }),
      mass([-108, -424], [2, 3], 92, { r: 5, turn: 30, crown: 40, dome: 8, tops: 14, sides: 3, skirt: 9 }),
      mass([-159, -399], [4, 3], 82, { r: 5, turn: 20, crown: 22, dome: 8, tops: 18, sides: 3, skirt: 9 }),
      mass([-115, -400], [3, 3], 62, { r: 5, turn: 70, crown: 18, dome: 7, tops: 16, sides: 3, skirt: 9 }),
    ], { turn: 4, low: 0, cell: 0.7, fine: 0.65, broken: 0.7, joints: [8, 10, 4, 8], cuts: [face(F.center, [F.size[0] / 2 + 0.4, F.size[1] / 2 + 0.6], 1.6)] }),
  );
  const r2 = peak("reflection-b");
  const r3 = peak("reflection-c");
  list.push(tower("reflection-b", r2.at, r2.radius, r2.top, 0, { cell: 0.9, seed: 83, around: 6, joints: [8.5, 11, 4, 8.5] }));
  list.push(tower("reflection-c", r3.at, r3.radius, r3.top, 0, { cell: 0.9, seed: 97, around: 3, joints: [8.5, 11, 4, 8.5] }));
  // The forge as one sees it from the first stretch; stops.mjs has the one the flight comes to.
  const f = peak("forge");
  list.push(
    body("forge", [f.at[0], f.top, f.at[1]], [
      mass(f.at, [34, 26], f.top, { r: 26, turn: 20, crown: 2, tops: 10, sides: 7, skirt: 11 }),
      mass([f.at[0] - 52, f.at[1] + 30], [8, 6], 66, { r: 9, turn: 40, tops: 26, sides: 5 }),
      mass([f.at[0] + 40, f.at[1] - 48], [9, 8], 142, { r: 10, turn: 70, tops: 34, sides: 5 }),
      mass([f.at[0] - 24, f.at[1] - 58], [9, 7], 124, { r: 9, turn: 10, tops: 30, sides: 5 }),
    ], { turn: 40, low: 0, cell: 0.95, broken: 0.75, joints: [9, 12, 4, 8.5], until: L.FIRST_UNTIL }),
  );
  list.push(...ranges());
  return list;
}

/** The far rows are drawn for the first stretch. Each goes when the flight has turned away from it (rock/range.mjs has the country of the later flight). */
const FAR_UNTIL = { "1-0": 307, "1-10": 276, "2-0": 476, "2-9": 217, "3-2": 236, "3-3": 217, "4-0": 493, "4-8": 238 };
/**
 * The country beyond: rows of towers out to 5 km. A row is a wandering line of hills; towers grow in clumps on
 * it with gaps between, never evenly. Towards the sun only low silhouettes stand.
 */
function ranges() {
  const roll = dice(4711);
  const eye = [0, 62, -60];
  const list = [];
  const rows = [
    // d = distance, n = massifs round the compass, up = degrees of the tallest over the horizon, r = towers
    { d: 660, n: 9, fine: 0.95, up: 9.0, r: [16, 34], scale: 1.1, cell: 1.3, low: 4 },
    { d: 1080, n: 11, fine: 1.1, up: 8.0, r: [22, 52], scale: 1.6, cell: 1.8, low: 6 },
    { d: 1800, n: 10, fine: 2.2, up: 6.4, r: [34, 86], scale: 2.4, cell: 2.9, low: 8 },
    { d: 2900, n: 9, fine: 3.2, up: 5.0, r: [55, 140], scale: 3.8, cell: 4.8, low: 10 },
    { d: 4400, n: 9, fine: 4, up: 4.1, r: [90, 220], scale: 5.8, cell: 8, low: 10 },
  ];
  rows.forEach((row, ri) => {
    const phase = roll() * 360;
    for (let i = 0; i < row.n; i++) {
      const mid = ((phase + ((i + 0.7 * roll()) * 360) / row.n + 180) % 360) - 180;
      const d0 = row.d * (0.88 + 0.3 * roll());
      const long = (360 / row.n) * (0.28 + 0.5 * roll());
      const tall = 0.45 + 0.55 * roll();
      // The crest wanders across the line of sight; towers stand shoulder to shoulder along it, the tallest off centre.
      const heart = 0.25 + 0.5 * roll();
      const bow = (roll() - 0.5) * 0.35;
      const masses = [];
      let last = null;
      for (let t = 0; t <= 1.0001; ) {
        const r = row.r[0] + (row.r[1] - row.r[0]) * roll() ** 1.3;
        const a = mid + (t - 0.5) * long;
        const d = d0 * (1 + bow * (t - 0.5) * 2 + (roll() - 0.5) * 0.07);
        const at = [eye[0] + Math.sin(rad(a)) * d, eye[2] - Math.cos(rad(a)) * d];
        const bell = Math.exp(-(((t - heart) / 0.42) ** 2));
        // Most of a massif only just breaks the cloud; one or two heads stand far over the rest.
        let up = row.up * tall * (0.10 + 0.90 * bell ** 1.6) * (0.55 + 0.6 * roll());
        const sun = Math.abs(((a + 47 + 540) % 360) - 180);
        if (sun < 24) {
          const k = Math.min(1, (24 - sun) / 9);
          up = up * (1 - k) + k * (0.25 + 1.1 * roll());
        }
        const clear = !(d < 900 && a > -27 && a < 35);
        const top = eye[1] + Math.tan(rad(up)) * d;
        if (clear) {
          masses.push(mass(at, [r * (0.1 + 0.5 * roll()), r * 0.2], top, { r: r * 0.6, turn: roll() * 180, crown: r * (0.8 + 1.3 * roll()), dome: r * 0.85, tops: r * (ri > 1 ? 0.5 : 0.85), sides: r * 0.25, skirt: ri > 1 ? 24 + 34 * roll() : ri ? 16 + 28 * roll() : 10 + 16 * roll(), gully: r * (0.2 + 0.7 * roll()) }));
          if (roll() < 0.8) {
            const b = roll() * 6.28;
            const q = r * (0.25 + 0.3 * roll());
            masses.push(mass([at[0] + Math.cos(b) * r * 1.15, at[1] + Math.sin(b) * r * 1.15], [q * 0.5, q * 0.2], top - (top - 25) * (0.12 + 0.4 * roll()), { r: q * 0.7, turn: roll() * 180, crown: q * 1.6, dome: q, tops: q * 1.5, sides: q * 0.3, skirt: 14 + 20 * roll() }));
          }
          // The saddle between two towers.
          if (last && roll() < 0.86) {
            const low = Math.min(top, last.top);
            const y = 24 + (low - 24) * (0.45 + 0.4 * roll());
            masses.push(wall(last.at, at, y, y * (0.9 + 0.2 * roll()), r * 0.45, { r: r * 0.25, crown: r * 0.6, dome: r * 0.5, tops: r * 1.1, sides: r * 0.3, skirt: 48 }));
          }
          last = { at, top };
        } else last = null;
        t += ((r * (1.0 + 1.1 * roll())) / d0) * (57.3 / long) * 1.25;
      }
      if (!masses.length) continue;
      const c = masses.reduce((s, m) => [s[0] + m.at[0] / masses.length, s[1] + m.at[1] / masses.length], [0, 0]);
      const made = body(`range-${ri}-${i}`, [c[0], 60, c[1]], masses, { turn: roll() * 90, low: row.low, cell: row.cell, scale: row.scale, broken: 0.85, follow: ri > 1 ? 0.9 : 0.75, fine: row.fine * 0.55, group: "far", material: "cliff_far", joints: [4.4, 6, 3, 8], lean: [(roll() - 0.5) * 0.12, (roll() - 0.5) * 0.12], until: FAR_UNTIL[`${ri}-${i}`] ?? 217 });
      // Behind the visitor stands the family of rock/range.mjs.
      if (Math.abs(mid) < 52) list.push(made);
    }
  });
  return list;
}

/** The court, the stair, the bridge ends, the pond and the way round it stay free. `r` = room the thing needs. */
export function inTheWay(x, y, z, r = 0) {
  if (Math.abs(x) < 28 + r && z > -42 - r && z < 46 && y > 36) return true;
  if (Math.abs(x) < 10.5 + r && z >= 44 && z < 150) return true;
  if (Math.hypot(x - L.NEEDLE.top[0], z - L.NEEDLE.top[2]) < 8 + r && y > 50) return true;
  if (Math.hypot(x - L.BRIDGE[2][0] + 1.5, z - L.BRIDGE[2][2] + 2) < 7 + r && y > 62) return true;
  if (Math.hypot(x - L.MIRROR[0], z - L.MIRROR[2]) < 9 + r && y > 60) return true;
  const [px, , pz] = L.POND.center;
  if (Math.hypot((x - px) / (L.POND.size[0] / 2 + r), (z - pz) / (L.POND.size[1] / 2 + r)) < 0.98 && y > 60) return true;
  // The deck of the bridge and the air a visitor needs over it.
  for (let i = 0; i < 2; i++) {
    const [a, b] = [L.BRIDGE[i], L.BRIDGE[i + 1]];
    const d = [b[0] - a[0], b[2] - a[2]];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (z - a[2]) * d[1]) / (d[0] ** 2 + d[1] ** 2)));
    if (Math.hypot(x - a[0] - d[0] * t, z - a[2] - d[1] * t) < 3.5 + r && y > a[1] + (b[1] - a[1]) * t - 6) return true;
  }
  return false;
}

/** The arrays the shader reads. */
export function packBodies(list, cellScale = 1) {
  const bodies = new ArrayBuffer(list.length * 128);
  const f = new Float32Array(bodies);
  const u = new Uint32Array(bodies);
  const prims = [];
  const cuts = [];
  const reach = new Float32Array(list.length * 8);
  list.forEach((b, i) => {
    const o = i * 32;
    f.set(b.origin, o);
    u[o + 3] = b.seed;
    f.set([Math.cos(rad(b.turn)), Math.sin(rad(b.turn)), ...b.lean], o + 4);
    f.set(b.joints, o + 8);
    f.set([b.broken, b.wander, b.warp, b.story ?? 0], o + 12);
    // A ground body names the rock it lies on.
    f.set([b.ground ? list.findIndex((x) => x.masses.some((m) => m.soil === b.id)) : 0, b.open, b.facets, b.tiers ?? 0], o + 16);
    f[o + 20] = b.scale;
    f[o + 21] = b.cell * cellScale;
    u[o + 22] = b.kind;
    f[o + 23] = b.shear;
    u.set([prims.length / 16, b.masses.length, cuts.length / 16, b.cuts.length], o + 24);
    f[o + 28] = b.follow;
    f[o + 29] = Math.max(0, ...b.masses.map((m) => (m.soil ? list.findIndex((x) => x.id === m.soil) + 1 : 0)));
    f.set(b.tone ?? [0, 0], o + 30);
    for (const m of b.masses) prims.push(...m.at, ...m.half, Math.cos(rad(m.turn)), Math.sin(rad(m.turn)), m.radius, m.skirt, m.top, m.top2, m.crown, m.tops, m.sides, m.soil ? list.findIndex((x) => x.id === m.soil) + 1 : 0, m.dome, m.gully);
    for (const c of b.cuts) cuts.push(c.kind, ...c.p, ...c.a, ...c.b, ...c.c);
    const box = reachOf(b);
    b.box = box;
    reach.set([...box[0], 0, ...box[1], 0], i * 8);
  });
  const primData = new Float32Array(Math.max(16, prims.length));
  primData.set(prims);
  const cutData = new Float32Array(Math.max(16, cuts.length));
  cutData.set(cuts);
  const cu = new Uint32Array(cutData.buffer);
  for (let i = 0; i < cuts.length; i += 16) cu[i] = cuts[i];
  return { bodies: new Uint8Array(bodies), prims: primData, cuts: cutData, reach };
}

function reachOf(b) {
  if (b.span) return b.span;
  if (b.kind === 3) return [b.origin.map((v) => v - 1.7), b.origin.map((v) => v + 1.7)];
  if (b.kind === 2) return [[b.origin[0] - 14, b.low, b.origin[2] - 14], [b.origin[0] + 20, b.origin[1] + 3, b.origin[2] + 18]];
  const lo = [Infinity, b.low, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const m of b.masses) {
    const c = Math.abs(Math.cos(rad(m.turn)));
    const s = Math.abs(Math.sin(rad(m.turn)));
    const top = Math.max(m.top, m.top2) + (m.soil ? 3 : 0);
    const spread = m.radius + m.sides + 11 * b.scale + 7 * b.wander * b.scale + (m.skirt * Math.max(0, top - b.low)) / 100 + (Math.max(...b.lean.map(Math.abs)) * Math.max(0, b.origin[1] - b.low));
    const e = [m.half[0] * c + m.half[1] * s + spread, m.half[0] * s + m.half[1] * c + spread];
    lo[0] = Math.min(lo[0], m.at[0] - e[0]);
    lo[2] = Math.min(lo[2], m.at[1] - e[1]);
    hi[0] = Math.max(hi[0], m.at[0] + e[0]);
    hi[2] = Math.max(hi[2], m.at[1] + e[1]);
    hi[1] = Math.max(hi[1], top - Math.min(0, m.crown) + m.tops * 0.35 + 5 * b.scale);
  }
  if (b.ground) hi[1] = b.origin[1] + 3;
  return [lo, hi];
}
