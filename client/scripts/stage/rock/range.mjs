// What stands between the nine stops and around them: ridges that carry the ways, and a small family of towers and
// ridges like those of Zhangjiajie and Huangshan, set down many times with turn and size.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { placement } from "../pack-lib.mjs";
import { body, dice, mass, tower } from "./bodies.mjs";
import { keepWay } from "./stops.mjs";

const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const rad = (d) => (d * Math.PI) / 180;
const at = (id, x, y) => L.stopPoint(L.stopOf(id), x, y);

/** The ways from stop to stop, end to end. The rock under each keeps `under` metres below the straight line. */
export const WAYS = [
  { id: "forge", from: [30, 76, -238], to: at("forge", 0, -57), under: 5, shows: L.SHOWS_FROM.forge },
  { id: "library", from: at("mission", 54, -12), to: at("library", 0, -49), under: 6, shows: L.SHOWS_FROM.steles },
  { id: "steles", from: at("library", -46, -11), to: at("steles", 0, -56), under: 5, shows: L.SHOWS_FROM.steles },
  { id: "scroll", from: at("steles", -15, 46), to: at("scroll", 12, -46), under: 5, shows: L.SHOWS_FROM.steles },
  { id: "formation", from: at("scroll", 46, -3.5), to: at("formation", 0, -62), under: 6, shows: L.SHOWS_FROM.formation },
  { id: "abode", from: at("formation", 0, 62), to: at("abode", -8, -53), under: 5, shows: L.SHOWS_FROM.formation },
  { id: "summit", from: at("abode", -54, 0), to: at("summit", 0, -42), under: 6, shows: L.SHOWS_FROM.steles },
];

/** A ridge under a way: heads and saddles, a sheer side here and there, never a wall of one height. */
function wayBody(w, k) {
  const roll = dice(500 + k * 37);
  const [a, b] = [w.from, w.to];
  const d = [b[0] - a[0], b[2] - a[2]];
  const len = Math.hypot(...d);
  const [ux, uz] = [d[0] / len, d[1] / len];
  const turn = (Math.atan2(uz, ux) * 180) / Math.PI;
  const n = Math.max(4, Math.round(len / 24));
  const masses = [];
  const crest = [];
  const bow = (roll() - 0.5) * 0.12 * len;
  const y = (t) => a[1] + (b[1] - a[1]) * t;
  const side = (t) => Math.sin(Math.PI * t) * bow;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const s = side(t) + (roll() - 0.5) * 5;
    // Heads come up to the way; between them the crest sags and the way needs a bridge.
    const sag = i % 2 ? 9 + 14 * roll() : 0;
    const q = i % 2 ? 4 : 5.5 + 3 * roll();
    const x = a[0] + d[0] * t - uz * s;
    const z = a[2] + d[1] * t + ux * s;
    crest.push([x, y(t) - w.under - sag, z]);
    masses.push(mass([x, z], [len / n / 2 + 1.5, 0.8], y(t) - w.under - sag, { r: q, turn: turn + (roll() - 0.5) * 16, crown: 4, dome: 5, tops: 5 + sag * 0.3, sides: 2.4, skirt: 20 + 16 * roll(), gully: 2.5 }));
    const way = roll() < 0.5 ? 1 : -1;
    const o = 9 + 9 * roll();
    const r = 3.5 + 3.5 * roll();
    masses.push(mass([x - uz * way * o, z + ux * way * o], [r, r * 0.4], y(t) - w.under - 12 - 26 * roll(), { r: r * 0.8, turn: turn + 90 * roll(), crown: r * 1.6, dome: r, tops: r * 1.8, sides: 2, skirt: 12 }));
  }
  const sea = Math.min(L.seaTop(a[0], a[2]), L.seaTop(b[0], b[2]));
  return { ...body(`way-${w.id}`, [(a[0] + b[0]) / 2, Math.max(a[1], b[1]), (a[2] + b[2]) / 2], masses, { turn: turn + 20 * roll(), low: sea - 44, cell: 0.55, broken: 0.85, open: 1.25, joints: [6, 8, 3, 7.2], wander: 0.5, seed: 3100 + k, group: "near", fine: 2.2, story: 0.9, tiers: 18 + 5 * (k % 4), tone: [((k * 5) % 7) / 7 - 0.45, ((k * 3) % 5) / 25 - 0.08], cuts: [...crest.slice(1).map((c, i) => keepWay(crest[i], c, w.id === "library" ? 13 : 10, w.id === "library" ? 26 : 12)), keepWay(a, crest[0], 11, 20), keepWay(crest[n - 1], b, 11, 20)] }), stop: "range", range: [w.shows, 65535] };
}

export function betweenBodies() {
  // The library stands there from frame 192 on. The end of its ridge that leans on it has to come with it, or one sees the
  // dark hollow where the two meet.
  const list = WAYS.map(wayBody).flatMap((b) => (b.id === "way-library" ? halves(b, WAYS.find((w) => w.id === "library").to, 62, L.SHOWS_FROM.library) : [b]));
  // A horn of rock past the forge: it closes the picture on the right where the flight turns to the arena.
  list.push({ ...tower("forge-horn", [106, -456], 27, 192, 8, { cell: 0.7, seed: 71, around: 6, broken: 0.75, way: Math.PI, fine: 1.6 }), stop: "range", range: [L.SHOWS_FROM.forge, 65535] });
  // The dressed cliff of 思過崖 has a sawn flank that only the arena sees: broken rock leans on it from there on.
  const lean = [[-122, -408, 4.4, 109, 20], [-119, -416, 5, 101, -35], [-124, -399, 3.6, 98, 60], [-116, -407, 3.6, 88, 10], [-118, -425, 5, 92, 75], [-113, -415, 4, 74, -20], [-122, -391, 4, 82, 40]];
  list.push({ ...body("reflection-apron", [-120, 109, -410], lean.map(([x, z, q, top, turn]) => mass([x, z], [q * 0.7, q * 0.3], top, { r: q * 0.75, turn, crown: q, dome: q, tops: q * 1.3, sides: 1.6, skirt: 12, gully: q * 0.4 })), { turn: 25, low: 34, cell: 0.7, broken: 0.85, open: 1.2, seed: 4103, group: "near", fine: 1.6, story: 0.6, tiers: 15, tone: [0.1, 0] }), stop: "range", range: [262, 65535] });
  // The forge lies in the shade of a mountain that is higher than the one the first stretch shows. So nothing changes in
  // those pictures, its upper part only throws a shadow (from frame 218 to 440) and is never drawn.
  list.push({
    ...body("reflection-crest", [-160, 200, -470], [
      ...[[-60, 206], [-36, 211], [-12, 205], [12, 212], [36, 207], [62, 210]].map(([side, top], i) => {
        const to = i % 2 ? 316 : 304;
        return mass([107 - 0.883 * to + 0.469 * side, -330 - 0.469 * to - 0.883 * side], [10, 5], top, { r: 6, turn: 118, crown: 5, dome: 6, tops: 5, sides: 1, skirt: 9 });
      }),
    ], { low: 120, cell: 2.4, scale: 1.4, fine: 8, seed: 4001, group: "near" }), stop: "range", ghost: true, range: [218, 440],
  });
  // What the flight sees through thin cloud before the sea has climbed: the lower halves of the later mountains.
  for (const s of L.STOPS.slice(1)) {
    const r = s.radius * 0.98;
    const roll = dice(s.hold);
    const masses = [mass([s.at[0], s.at[2]], [r * 0.4, r * 0.36], s.sea - 18, { r: r * 0.6, turn: roll() * 90, crown: 3, dome: 14, tops: 6, sides: 7, skirt: 9, gully: 5 })];
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.7 * roll()) / 6) * 6.283;
      const q = r * (0.2 + 0.2 * roll());
      masses.push(mass([s.at[0] + Math.cos(a) * r, s.at[2] + Math.sin(a) * r], [q * 0.5, q * 0.3], s.sea - 40 - (s.sea - 20) * 0.7 * roll(), { r: q * 0.7, turn: roll() * 180, crown: q, dome: q, tops: q * 1.4, sides: 3, skirt: 11 }));
    }
    list.push({ ...body(`foot-${s.id}`, [s.at[0], s.sea - 18, s.at[2]], masses, { low: 8, cell: 1.8, scale: 1.7, fine: 4.5, broken: 0.85, follow: 0.6, seed: 4000 + s.hold, group: "near", material: "cliff_far" }), stop: "range", range: [L.SHOWS_FROM[s.id], 65535] });
  }
  list.push({ ...body("foot-icefire", [L.ICE_FIRE.center[0], 100, L.ICE_FIRE.center[2]], [mass([L.ICE_FIRE.center[0], L.ICE_FIRE.center[2]], [44, 34], 98, { r: 34, crown: 6, dome: 16, tops: 14, sides: 9, skirt: 16, gully: 10 })], { low: 8, cell: 2, scale: 1.9, fine: 4.5, follow: 0.6, seed: 4999, group: "near", material: "cliff_far" }), stop: "range", range: [L.SHOWS_FROM.icefire, 65535] });
  return list;
}

/** Splits a body in two: what stands within `r` metres of a place shows from frame `from`, the rest when the body did. */
function halves(b, [x, , z], r, from) {
  const near = (m) => Math.hypot(m.at[0] - x, m.at[1] - z) < r;
  return [
    { ...b, id: `${b.id}-end`, masses: b.masses.filter(near), range: [from, b.range[1]] },
    { ...b, masses: b.masses.filter((m) => !near(m)) },
  ];
}

/** The family. `r` = how wide it stands, `h` = how tall it is; each stands alone, far out, and is set down by place(). */
export const KINDS = [
  { id: "kin-column", r: 13, h: 175, near: 48 },
  { id: "kin-pair", r: 21, h: 160, near: 48 },
  { id: "kin-cluster", r: 34, h: 165, near: 60 },
  { id: "kin-tower", r: 33, h: 200, near: 60 },
  { id: "kin-fin", r: 48, h: 150, near: 60 },
  { id: "kin-spire", r: 25, h: 185, near: 60 },
  { id: "kin-ridge", r: 88, h: 150, near: 80 },
  { id: "kin-islet", r: 24, h: 95, near: 42 },
  { id: "kin-foot", r: 30, h: 230, near: 300 },
  // A mountain, not a tower: only a few stand, far out. And what is left of one: stumps and leaning slabs.
  { id: "kin-giant", r: 82, h: 330, near: 210 },
  { id: "kin-stump", r: 15, h: 72, near: 40 },
];
const spot = (k) => [9000 + k * 700, 9000];

export function family() {
  const out = [];
  const make = (k, masses, o = {}) => {
    const kind = KINDS[k];
    const [x, z] = spot(k);
    const roll = dice(7000 + k * 131);
    out.push({ ...body(kind.id, [x, kind.h, z], masses, { low: 0, turn: roll() * 90, lean: [(roll() - 0.5) * 0.07, (roll() - 0.5) * 0.07], cell: 0.62, broken: 0.8, open: 1.2, joints: [6, 8.2, 3, 7.6], seed: 7000 + k * 131, group: "near", fine: 1.6, story: 0.49, tiers: 22, ...o }), stop: "range", near: kind.near, pieces: 62 });
  };
  /** A head on its own shaft: narrow waist, broad worn top. dx, dz from the middle. */
  const head = (k, dx, dz, q, up, o = {}) => {
    const [x, z] = spot(k);
    return mass([x + dx, z + dz], [q * (o.long ?? 0.35), q * 0.15], up, { r: q * 0.62, turn: o.turn ?? 0, crown: o.crown ?? q * 1.1, dome: o.dome ?? q * 0.9, tops: q * 1.0, sides: q * 0.22, skirt: o.skirt ?? 4, gully: o.gully ?? q * 0.5 });
  };
  // One slender column, the kind that made Zhangjiajie famous, and a broken one at its foot.
  make(0, [head(0, 0, 0, 10, 175, { turn: 20, crown: 9, skirt: 2.4 }), head(0, 8, 3, 7, 138, { turn: 60, crown: 8 }), head(0, -7, -6, 6, 92, { turn: 110 }), head(0, 3, -10, 6, 58, { turn: 5, skirt: 8 })], { joints: [5, 6.6, 2.6, 5.4], tiers: 21, story: 0.3, seed: 7019, lean: [0.05, -0.03], tone: [0.2, 0.05] });
  // Two that lean away from each other, with a window of air between.
  make(1, [head(1, -9, 1, 10, 160, { turn: -15, crown: 8, skirt: 3 }), head(1, 9.5, -2, 9, 142, { turn: 35, crown: 9, skirt: 3 }), head(1, 1, 8, 8, 84, { turn: 80 }), head(1, -15, 9, 7, 66, { turn: 10, skirt: 9 }), head(1, 16, 6, 6.5, 98, { turn: 130, skirt: 6 })], { joints: [5.6, 7.4, 2.8, 7.2], tiers: 18, tone: [-0.3, 0] });
  // A stand of columns.
  make(2, [head(2, 0, 0, 12, 165, { turn: 10, crown: 9, skirt: 3 }), head(2, 17, 6, 10, 148, { turn: 50, crown: 8, skirt: 3 }), head(2, -15, 9, 9, 131, { turn: -30, crown: 9, skirt: 3 }), head(2, -9, -17, 10, 152, { turn: 80, crown: 9, skirt: 3 }), head(2, 13, -15, 8, 117, { turn: 5, skirt: 4 }), head(2, 28, -4, 7, 96, { turn: 65, skirt: 6 }), head(2, -26, -4, 7, 88, { turn: 25, skirt: 6 }), head(2, 4, 21, 8, 104, { turn: 120, skirt: 5 })], { tiers: 15, tone: [0.1, -0.04] });
  // A broad tower with a split crown.
  make(3, [head(3, -3, 0, 22, 200, { turn: 15, long: 0.5, crown: 20, gully: 19, skirt: 5 }), head(3, 16, 7, 14, 171, { turn: 55, crown: 15, gully: 8 }), head(3, -20, 8, 11, 138, { turn: -25, crown: 13, skirt: 6 }), head(3, 7, -19, 11, 122, { turn: 70, crown: 12, skirt: 7 }), head(3, -11, -18, 10, 96, { turn: 100, skirt: 8 }), head(3, 27, -8, 8, 84, { turn: 20, skirt: 9 })], { joints: [7, 9.4, 3, 8], tiers: 27, tone: [-0.2, 0.02] });
  // A fin of rock, high at one end.
  {
    const p = spot(4);
    const m = (dx, dz, ex, ey, up, o) => mass([p[0] + dx, p[1] + dz], [ex, ey], up, { r: 5, crown: 12, dome: 9, tops: 15, sides: 3, skirt: 7, gully: 9, ...o });
    make(4, [m(-24, 2, 11, 2, 150, { turn: 6 }), m(-3, 0, 12, 1.6, 128, { turn: -5 }), m(18, 3, 11, 1.8, 137, { turn: 9 }), m(37, 6, 8, 1.4, 101, { turn: 14 }), m(-38, -5, 5, 2, 108, { turn: 40 }), m(-10, 13, 6, 3, 78, { turn: 70, r: 6 }), m(12, -11, 7, 3, 86, { turn: 30, r: 6 }), m(30, -8, 5, 3, 60, { turn: 100, r: 6, skirt: 12 })], { joints: [5.4, 7.6, 2.8, 8.4], tiers: 31, lean: [0.06, 0.05], tone: [0.3, 0] });
  }
  // Huangshan: smooth granite drawn up to a point.
  make(5, [head(5, 0, 0, 17, 185, { turn: 30, crown: 62, dome: 17, gully: 15, skirt: 9 }), head(5, 11, 8, 11, 143, { turn: 75, crown: 38, dome: 12, skirt: 9 }), head(5, -12, 6, 10, 122, { turn: -10, crown: 34, dome: 11, skirt: 10 }), head(5, 3, -14, 10, 104, { turn: 50, crown: 30, dome: 11, skirt: 11 }), head(5, -18, -9, 7, 70, { turn: 110, crown: 20, dome: 8, skirt: 13 })], { joints: [8.4, 11, 3.4, 13], broken: 0.6, open: 1.35, tiers: 44, tone: [-0.4, 0.08] });
  // A whole wall of heads for the middle distance.
  {
    const p = spot(6);
    const roll = dice(616);
    const masses = [];
    let x = -74;
    const tall = [84, 118, 150, 126, 97, 134, 108, 76];
    for (let i = 0; i < 8; i++) {
      const q = 9 + 5 * roll();
      masses.push(mass([p[0] + x, p[1] + (roll() - 0.5) * 16], [q * 0.8, q * 0.25], tall[i], { r: q * 0.6, turn: (roll() - 0.5) * 60, crown: q * (0.9 + roll()), dome: q, tops: q * 1.1, sides: q * 0.25, skirt: 7, gully: q * 0.7 }));
      if (i < 7) masses.push(mass([p[0] + x + 10, p[1] + (roll() - 0.5) * 8], [9, 1.6], Math.min(tall[i], tall[i + 1]) * (0.55 + 0.2 * roll()), { r: 5, turn: (roll() - 0.5) * 20, crown: 8, dome: 8, tops: 12, sides: 3, skirt: 15 }));
      masses.push(mass([p[0] + x + (roll() - 0.5) * 12, p[1] + (roll() < 0.5 ? -1 : 1) * (13 + 7 * roll())], [4, 2], tall[i] * (0.35 + 0.3 * roll()), { r: 4.5, turn: roll() * 180, crown: 8, dome: 7, tops: 10, sides: 2, skirt: 13 }));
      x += 18 + 6 * roll();
    }
    make(6, masses, { cell: 0.8, joints: [6.4, 8.8, 3, 8], fine: 1.3, tiers: 23 });
  }
  // Low islets that only just stand out of the cloud.
  make(7, [head(7, 0, 0, 13, 95, { turn: 25, crown: 5, dome: 7, skirt: 5 }), head(7, 14, 6, 8, 78, { turn: 70, crown: 7, skirt: 7 }), head(7, -13, 8, 7, 66, { turn: 0, crown: 7, skirt: 8 }), head(7, -6, -13, 8, 72, { turn: 100, crown: 8, skirt: 8 })], { joints: [5.6, 7.4, 2.8, 6.8], tiers: 12, tone: [-0.15, -0.05] });
  // Nothing but a shaft in the cloud, under towers that stand above a low sea.
  make(8, [head(8, 0, 0, 26, 230, { turn: 20, crown: 8, dome: 14, skirt: 7, gully: 8 }), head(8, 14, 10, 14, 170, { skirt: 9 }), head(8, -15, 6, 13, 140, { skirt: 9 })], { cell: 1.9, scale: 1.7, fine: 2, follow: 0.6, material: "cliff_far", story: 0 });
  // The great one: a wall on one side, shoulders that step down on the other, a head split by a gorge. Its columns stand
  // out little: with 9 m some of them stuck out of its flank like square beams.
  {
    const p = spot(9);
    const m = (dx, dz, ex, ey, up, o) => mass([p[0] + dx, p[1] + dz], [ex, ey], up, { r: 15, crown: 60, dome: 26, tops: 42, sides: 3, skirt: 11, gully: 34, ...o });
    make(9, [
      m(-14, -6, 17, 9, 330, { turn: 18, r: 17 }), m(22, 4, 12, 9, 292, { turn: -24 }), m(-44, 10, 11, 10, 246, { turn: 50 }), m(48, -8, 10, 9, 214, { turn: 12, crown: 40 }),
      m(4, 36, 14, 8, 190, { turn: 74, crown: 44 }), m(-26, -38, 10, 8, 232, { turn: -40, crown: 50 }), m(62, 22, 8, 7, 138, { turn: 60, crown: 30, r: 11, gully: 16 }), m(-66, -10, 8, 7, 152, { turn: 20, crown: 34, r: 11, gully: 18 }),
      m(30, -40, 9, 6, 168, { turn: 100, crown: 36, r: 12, gully: 20 }), m(-38, 46, 8, 7, 112, { turn: 130, crown: 26, r: 11, gully: 14 }),
    ], { cell: 1.25, scale: 1.7, joints: [6.6, 9, 3, 8], tiers: 24, fine: 0.95, story: 0.55, broken: 0.35, tone: [-0.15, 0.04] });
  }
  make(10, [head(10, 0, 0, 7, 72, { turn: 25, crown: 9, skirt: 6 }), head(10, 8, 4, 5.5, 47, { turn: 70, crown: 7, skirt: 8 }), head(10, -8, 5, 5, 58, { turn: 0, crown: 9, skirt: 7 }), head(10, -4, -9, 5.4, 34, { turn: 100, crown: 7, skirt: 9 })], { joints: [4.4, 5.8, 2.4, 5], tiers: 14, lean: [0.08, 0.05], tone: [0.1, -0.05] });
  return out;
}

/** Straight lines the holds need free: [frame, compass from, to, highest top allowed over the horizon in degrees]. */
const VIEWS = [
  [352, 2, 44, 7], [440, -30, 12, 9],
  [516, -52, -34, -1], [516, -68, -10, 9],
  [560, -52, -26, 3], [619, -52, -4, 4],
  [700, 34, 60, 5], [772, 40, 80, 1.5], [830, 28, 62, 3],
  [974, -54, -26, 4], [1040, -48, -16, 4],
  [1103, -74, -34, 2.5], [1103, -34, -8, 9], [1130, -30, 14, 14],
  [1208, 24, 62, -1], [1380, -8, 26, 16], [1380, -30, -8, 9], [1440, -40, 14, 14], [1520, -60, -22, 11],
  [1600, -44, 0, 3], [1647, -26, 42, -0.5], [1700, -4, 52, 0.5],
];

/**
 * Sets the family down. Each copy keeps off the flight, off the stops and their ways, out of the sun of the holds and
 * out of the pictures' quiet places. Returns { kind, matrix, tint, at, top, r }.
 */
export function place({ camera, say = () => {} }) {
  const roll = dice(20261222);
  const out = [];
  const path0 = [];
  for (let f = 27; f <= 1729; f += 2) path0.push([...camera[f - 1].p, f]);
  const sunAt = (f) => {
    const K = L.SUN_KEYS;
    let i = 1;
    while (i < K.length - 1 && K[i][0] < f) i++;
    const t = Math.min(1, Math.max(0, (f - K[i - 1][0]) / (K[i][0] - K[i - 1][0])));
    return [K[i - 1][1] + (K[i][1] - K[i - 1][1]) * t, K[i - 1][2] + (K[i][2] - K[i - 1][2]) * t];
  };
  const suns = L.STOPS.flatMap((s) => [-45, 0, 45].map((d) => ({ s, sun: sunAt(s.hold + d) }))).filter((x) => x.sun[1] > 1 && x.s.id !== "forge");
  const near = (x, z, a, b) => {
    const d = [b[0] - a[0], b[2] - a[2]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (z - a[2]) * d[1]) / (d[0] ** 2 + d[1] ** 2)));
    return Math.hypot(x - a[0] - d[0] * t, z - a[2] - d[1] * t);
  };
  const ok = (x, z, r, top, air) => {
    // The first stretch keeps the country it was built with.
    if (z > -300 && x > -330 && x < 330 && z < 330) return false;
    if (z > -420 && x < -60 && x > -330) return false;
    for (const p of path0) {
      const d = Math.hypot(x - p[0], z - p[2]) - r;
      if (d < air && top > p[1] - 14) return false;
      if (d < 0 && top > p[1] - 22) return false;
    }
    for (const s of L.STOPS) if (Math.hypot(x - s.at[0], z - s.at[2]) < s.radius + r + 14) return false;
    if (Math.hypot(x - L.ICE_FIRE.center[0], z - L.ICE_FIRE.center[2]) < 150 + r) return false;
    for (const w of WAYS) if (near(x, z, w.from, w.to) < r + 9) return false;
    if (near(x, z, [76, 95, -375], [-2, 120, -452]) < r + 12 || near(x, z, [-69, 119, -503], [-118, 140, -586]) < r + 14) return false;
    for (const { s, sun } of suns) {
      const [sx, sz] = [Math.sin(rad(sun[0])), -Math.cos(rad(sun[0]))];
      const [dx, dz] = [x - s.at[0], z - s.at[2]];
      const to = dx * sx + dz * sz;
      if (to > 0 && Math.abs(dx * sz - dz * sx) < r + s.radius * 0.75 && top > s.at[1] + (to - s.radius) * Math.tan(rad(sun[1])) - 3) return false;
    }
    for (const [f, from, till, up] of VIEWS) {
      const e = camera[f - 1].p;
      const [dx, dz] = [x - e[0], z - e[2]];
      const d = Math.hypot(dx, dz);
      const wide = (Math.atan2(r, d) * 180) / Math.PI;
      const a = (Math.atan2(dx, -dz) * 180) / Math.PI;
      if (a + wide > from && a - wide < till && (Math.atan2(top - e[1], d) * 180) / Math.PI > up) return false;
    }
    return true;
  };
  /** First frame a copy may show: the first stretch keeps its picture, and nothing springs up inside the view. -1 = never. */
  const seenAt = (f, x, z, r) => {
    const { p, q } = camera[f - 1];
    const [dx, dz] = [x - p[0], z - p[2]];
    const d = Math.hypot(dx, dz);
    const off = Math.atan2(dx, -dz) - Math.atan2(-2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] ** 2 + q[1] ** 2));
    return d < r || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < rad(30.5) + Math.asin(Math.min(1, r / d));
  };
  const from = (x, z, r) => {
    let last = 0;
    for (let f = 27; f <= 217; f += 2) if (seenAt(f, x, z, r)) last = f;
    if (!last) return 0;
    if (last < 188) return 192;
    for (let f = Math.max(192, last); f <= 420; f++) if (!seenAt(f, x, z, r)) return f;
    return -1;
  };
  const add = (k, x, z, top, s) => {
    const kind = KINDS[k];
    const shows = from(x, z, kind.r * s);
    if (shows < 0) return null;
    const tone = 0.80 + 0.32 * roll();
    const hue = (roll() - 0.5) * 0.14;
    const c = { kind: kind.id, at: [x, z], top, r: kind.r * s, s, range: [shows, 65535], matrix: placement([x, top, z], roll() * Math.PI * 2, s), tint: [tone * (1 + hue), tone, tone * (1 - hue)] };
    out.push(c);
    // The sea climbs with the flight; before that one would see where the short ones end.
    const end = top - kind.h * s;
    if (end > 26) out.push({ ...c, foot: true, kind: "kin-foot", top: end + 14, matrix: placement([x, end + 14, z], roll() * 6.28, Math.min(1.3, Math.max(0.42, (kind.r * s) / 34))) });
    return c;
  };
  const free = (x, z, r, gap) => out.every((c) => c.foot || Math.hypot(c.at[0] - x, c.at[1] - z) > (c.r + r) * gap);
  // Rings round the flight: near ones that slide past, a middle ground, and the wide country behind.
  // First by hand: the islands under the moon, seen from the summit. Compass from its hold, distance, top, kind, size.
  const eye = camera[1639 - 1].p;
  // The moon stands over compass 19: under it all keeps low, to both sides a few rise over the horizon.
  for (const [a, d, top, k, s] of [[-28, 260, 322, 10, 1.5], [-23, 480, 343, 3, 1.25], [-18, 640, 330, 2, 1.2], [-13, 900, 356, 5, 2.0], [-9, 430, 318, 7, 1.3], [-4, 1150, 352, 6, 2.3], [0, 620, 326, 1, 1.3], [5, 860, 318, 6, 1.7], [10, 1400, 334, 3, 2.6], [15, 560, 310, 10, 1.6], [21, 980, 318, 7, 2.0], [26, 620, 322, 0, 1.3], [31, 760, 362, 9, 1.0], [37, 420, 334, 5, 1.15], [41, 300, 316, 10, 1.4], [-36, 330, 336, 2, 1.1], [-44, 640, 340, 6, 1.6], [48, 520, 338, 3, 1.4]]) {
    const [x, z] = [eye[0] + Math.sin(rad(a)) * d, eye[2] - Math.cos(rad(a)) * d];
    add(k, x, z, top, s);
  }
  // The great ones that give a picture its far layer: [frame, compass from there, distance, degrees over the horizon, kind, size].
  for (const [f, a, d, up, k, s] of [
    [580, -60, 720, 6.5, 9, 0.95], [580, -52, 1250, 2.6, 6, 2.2], [772, 93, 690, 6, 9, 0.9], [772, 82, 1500, 1.4, 6, 2.6], [850, 31, 1250, 2.8, 9, 1.15], [850, 24, 2100, 2.6, 6, 4.2],
    [974, -68, 640, 8, 9, 1.0], [974, -60, 1500, 3.4, 3, 3.0], [1160, -26, 900, 4, 9, 1.1], [1540, -74, 760, 5, 9, 1.05], [1540, -62, 1400, 1.6, 6, 2.6], [1647, -15, 820, 5.4, 9, 1.2], [1647, -8, 1350, 2.3, 5, 3.0], [1647, 38, 1150, 3.2, 9, 1.05], [1700, 48, 700, 3.5, 3, 1.7],
  ]) {
    const e = camera[f - 1].p;
    const [x, z] = [e[0] + Math.sin(rad(a)) * d, e[2] - Math.cos(rad(a)) * d];
    const top = e[1] + Math.tan(rad(up)) * d;
    const near = Math.min(...L.STOPS.map((q) => Math.hypot(x - q.at[0], z - q.at[2]) - q.radius));
    const fly = Math.min(...path0.map((p) => Math.hypot(x - p[0], z - p[2])));
    const c = near > KINDS[k].r * s + 20 && fly > KINDS[k].r * s + 40 ? add(k, x, z, top, s) : null;
    if (!c) say(`  no room for the great one of frame ${f} at ${a}`);
  }
  const rings = [
    // Few giants first; the rest gathers round what already stands and leaves the sea open between.
    { n: 4, tries: 9000, from: 210, to: 620, kinds: [9], size: [0.72, 1.25], rise: [130, 250], gap: 1.9 },
    { n: 26, tries: 9000, from: 9, to: 60, kinds: [0, 1, 7, 10, 10, 7], size: [0.5, 0.95], rise: [4, 74], gap: 1.9, group: 0.5 },
    { n: 34, tries: 9000, from: 60, to: 190, kinds: [0, 1, 2, 3, 4, 5, 7, 2, 5], size: [0.55, 1.25], rise: [8, 118], gap: 1.6, group: 0.75 },
    { n: 40, tries: 9000, from: 190, to: 460, kinds: [2, 3, 4, 5, 6, 0, 1, 3], size: [0.7, 1.6], rise: [10, 150], gap: 1.4, group: 0.7 },
    { n: 46, tries: 9000, from: 460, to: 900, kinds: [3, 6, 6, 5, 2, 4], size: [1.2, 2.0], rise: [20, 150], gap: 1.1 },
    { n: 40, tries: 9000, from: 900, to: 1700, kinds: [6, 3, 6, 5, 2], size: [1.9, 3.4], rise: [40, 230], gap: 1.0 },
    { n: 34, tries: 9000, from: 1700, to: 3600, kinds: [6, 6, 3, 5], size: [3.4, 6.2], rise: [70, 400], gap: 0.95 },
  ];
  for (const g of rings) {
    let n = 0;
    for (let t = 0; t < g.tries && n < g.n; t++) {
      const p = path0[Math.floor((0.05 + 0.95 * roll()) * path0.length)];
      const k = g.kinds[Math.floor(roll() * g.kinds.length)];
      const s = g.size[0] + (g.size[1] - g.size[0]) * roll();
      const r = KINDS[k].r * s;
      const a = roll() * Math.PI * 2;
      const d = r + g.from + (g.to - g.from) * roll();
      const [x, z] = [p[0] + Math.cos(a) * d, p[2] + Math.sin(a) * d];
      const sea = L.seaTop(x, z);
      // Few are tall. Those that are stand well over their neighbours.
      const top = sea + g.rise[0] + (g.rise[1] - g.rise[0]) * roll() ** 2.1;
      if (top - KINDS[k].h * s > sea - 38) continue;
      if (!free(x, z, r, g.gap) || !ok(x, z, r, top, g.from)) continue;
      const c = add(k, x, z, top, s);
      if (!c) continue;
      n++;
      // What stands close by it, lower and smaller.
      for (let i = 0; i < 3 && roll() < (g.group ?? 0); i++) {
        const kk = [10, 7, 10, 0][Math.floor(roll() * 4)];
        const q = s * (0.35 + 0.5 * roll());
        const b = roll() * Math.PI * 2;
        const e = r + KINDS[kk].r * q * (0.7 + 0.9 * roll());
        const [u, v] = [x + Math.cos(b) * e, z + Math.sin(b) * e];
        const t1 = L.seaTop(u, v) + 5 + (top - sea) * (0.12 + 0.5 * roll());
        if (t1 - KINDS[kk].h * q > L.seaTop(u, v) - 26) continue;
        if (free(u, v, KINDS[kk].r * q, 0.55) && ok(u, v, KINDS[kk].r * q, t1, g.from)) add(kk, u, v, t1, q);
      }
    }
    say(`  ${n} of ${g.n} stand ${g.from} to ${g.to} m from the flight`);
  }
  return out;
}
