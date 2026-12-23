// The islands' bodies: which lumps each is grown together from, what has broken out of it, where it is level for a
// building. Metres, y = 0 at the ground on top, the middle of the plan at 0, 0. body.c turns them into stone.
/**
 * What hangs: a rounded box seen from above (half its sides, corner radius) that draws in to a tip `deep` metres down, or to
 * a stump where the rest has broken off (foot: so much of its width is left there).
 */
export const hang = (x, z, ex, ez, r, deep, o = {}) => ({ hangs: 1, soil: o.soil ?? 1, x, z, ex, ez, r, turn: o.turn ?? 0, top: o.top ?? 0, deep, wall: o.wall ?? 0.16, power: o.power ?? 0.85, tx: o.tip?.[0] ?? 0, tz: o.tip?.[1] ?? 0, crown: o.crown ?? 2, dome: o.dome ?? 9, tops: o.tops ?? 1.5, sides: o.sides ?? 5, skirt: 0, foot: o.foot ?? 0 });
/** What stands on it: a head of rock that spreads `skirt` metres for every 100 m down. */
export const head = (x, z, ex, ez, r, top, o = {}) => ({ hangs: 0, soil: 0, x, z, ex, ez, r, turn: o.turn ?? 0, top, deep: 1, wall: 0, power: 1, tx: 0, tz: 0, crown: o.crown ?? r * 0.9, dome: o.dome ?? r * 1.1, tops: o.tops ?? r, sides: o.sides ?? 3, skirt: o.skirt ?? 16, foot: 0 });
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
/** A single spire that hangs from the main mass, r thick where it leaves it at height `top`, its tip `deep` metres under that. */
export const root = (x, z, r, top, deep, o = {}) => hang(x, z, r * 0.25, r * 0.1, r, deep, { soil: 0, top, turn: (x * 7 + z * 3) % 3, wall: 0.12, power: 1.05, sides: r * 0.35, dome: r * 0.7, crown: 0, tops: 0, ...o });
/**
 * The mountain that hangs: one great root whose tip lies off the middle, and n lesser ones that crowd round it, the
 * longer the nearer they are to it. So the whole draws in to one end, like a peak stood on its head.
 * at: middle of the plan, wide: half its sides, deep: metres to the tip, tip: where that has wandered to, foot: the great
 * root ends in a stump. Of the lesser ones every other does.
 */
export function roots(seed, n, { at = [0, 0], wide, deep, tip, thick, turn = 0, foot = 0, power = 1.1 }) {
  const roll = dice(seed);
  const under = -0.09 * deep;
  const list = [root(at[0] + tip[0] * 0.35, at[1] + tip[1] * 0.35, thick, under, deep + under, { tip: [tip[0] * 0.65, tip[1] * 0.65], power, foot })];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + seed + 0.5 * (roll() - 0.5);
    const d = Math.sqrt((i + 0.8) / (n + 0.4));
    const [u, v] = [Math.cos(a) * d * wide[0] * 0.86, Math.sin(a) * d * wide[1] * 0.86];
    const p = [at[0] + u * Math.cos(turn) - v * Math.sin(turn), at[1] + u * Math.sin(turn) + v * Math.cos(turn)];
    const long = deep * (1 - 0.92 * d ** 1.1) * (0.55 + 0.45 * roll()) + 0.13 * deep;
    const r = thick * (0.66 - 0.24 * d) * (0.85 + 0.45 * roll());
    list.push(root(p[0], p[1], r, under * (0.8 + 0.7 * roll()), long, { tip: [(tip[0] - u) * (0.3 + 0.3 * roll()), (tip[1] - v) * (0.3 + 0.3 * roll())], foot: i % 2 ? 0 : 0.25 + 0.35 * roll() }));
  }
  return list;
}

/**
 * scale: how large its blocks are (1 = as in the mountains' walls); ragged: how unevenly deep its columns hang; cell: how finely it is worked out; error: how far the
 * thinned surface may move at full detail; tone: cold or warm, dark or light.
 */
export const BODIES = {
  /** The first island of the flight: broad, crags at its left end and under them its one stump; from there the rest climbs away in steps. */
  dawn: {
    seed: 4101, scale: 0.95, cell: 0.5, error: 0.35, turn: 0.35, tiers: 19, tone: [-0.25, -0.06],
    lumps: [
      hang(0, 0, 22, 8, 22, 44, { turn: 0.15, wall: 0.2, power: 1, tip: [-6, 3], foot: 0.3 }),
      hang(37, 9, 7, 4, 13, 26, { top: -3, turn: 0.8, wall: 0.3, power: 0.9, tip: [-9, -2] }),
      hang(-34, -7, 5, 3, 13, 46, { top: 2, wall: 0.34, power: 0.8, tip: [4, 2], foot: 0.35 }),
      ...roots(41, 8, { at: [-20, 0], wide: [27, 18], deep: 82, tip: [-9, 5], thick: 19, turn: 0.15, foot: 0.55 }),
      ...roots(46, 4, { at: [14, 4], wide: [17, 13], deep: 40, tip: [-8, 2], thick: 12, turn: 0.15, foot: 0.45 }),
      head(-36, -10, 2, 1, 5.5, 33, { turn: 0.6, skirt: 20 }), head(-27, -17, 1.5, 1, 4, 20, { turn: 1.4, skirt: 20 }), head(-44, -2, 1.5, 1, 4, 14, { turn: 2.2 }),
      head(50, 11, 1.2, 0.8, 2.6, 4, { turn: 0.2 }), head(14, -21, 2.5, 1, 3, 6, { turn: 0.9 }),
    ],
    bites: [{ at: [30, -20, 26], half: [14, 7, 11], turn: 0.3 }, { at: [-24, -26, 22], half: [12, 11, 9], turn: -0.4 }, { at: [6, -22, -30], half: [16, 8, 11], turn: 0.1 }],
    seats: [{ at: [6, 4], y: 2.4, r: 8 }, { at: [33, 11], y: -0.5, r: 7 }],
  },
  /** A writing brush held point down: a tall shaft of rock, a ledge round it, and under that the tuft, which swells and runs out to one point. */
  brush: {
    seed: 5231, scale: 0.8, cell: 0.45, error: 0.3, turn: 1.1, tiers: 15, tone: [-0.1, 0.03], lean: [0.04, -0.03],
    lumps: [
      hang(0, 0, 3, 2, 14, 40, { turn: 0.5, wall: 0.2, power: 0.8, tip: [2, -1] }),
      hang(1, 0, 4, 3, 19, 92, { top: -15, soil: 0, turn: 0.5, wall: 0.06, power: 0.72, tip: [7, -4], dome: 12, crown: 7 }),
      hang(14, 5, 3, 1.5, 7, 24, { top: -3, wall: 0.3, power: 0.8, tip: [-7, -3] }),
      root(6, -6, 8, -20, 62, { tip: [3, 2] }), root(-8, 5, 7, -18, 48, { tip: [10, -5] }),
      head(-3, -1.5, 1.8, 1.4, 5.2, 78, { turn: 0.3, tops: 5, skirt: 5, sides: 2 }), head(-6, 2, 1.2, 0.8, 3.2, 49, { turn: 1.1, skirt: 6, sides: 2 }), head(2, -5, 1.2, 0.8, 2.8, 27, { turn: 2, skirt: 8 }),
    ],
    bites: [{ at: [18, -34, 10], half: [7, 8, 8], turn: 0.4 }],
    seats: [{ at: [13, 5], y: -2, r: 4.2 }],
  },
  /** The court: a whole range of mountains stood on its head, broad enough on top for halls. It draws in from both sides to one long peak; the crags stand at one end. */
  court: {
    seed: 6337, scale: 1.5, cell: 0.95, error: 0.75, turn: -0.15, tiers: 17, tone: [0.05, 0], hills: 0.9, ragged: 0.6,
    lumps: [
      hang(-6, 0, 72, 24, 28, 92, { turn: 0.04, wall: 0.12, power: 0.86, tip: [10, 3] }),
      hang(80, -5, 14, 10, 20, 34, { top: 8, turn: 0.3, wall: 0.3, power: 0.8, tip: [-18, 2] }),
      ...roots(63, 7, { at: [4, 2], wide: [44, 34], deep: 134, tip: [14, 4], thick: 32, turn: 0.04, power: 0.95 }),
      root(-62, 6, 17, -12, 54, { tip: [16, 0], foot: 0.3 }), root(-38, -8, 19, -14, 78, { tip: [14, 4], foot: 0.2 }), root(62, 2, 19, -8, 74, { tip: [-14, 0], foot: 0.25 }),
      head(90, -13, 2.5, 2, 8, 64, { turn: 0.4, skirt: 17 }), head(78, -21, 2, 1.5, 6.5, 47, { turn: 1.1, skirt: 17 }), head(99, -2, 2, 1.5, 5.5, 40, { turn: 2, skirt: 17 }), head(63, -27, 2, 1.2, 5.5, 25, { turn: 0.2, skirt: 17 }), head(-96, -14, 2, 1.5, 5, 19, { turn: 1.5 }), head(6, -40, 4, 2, 6, 12, { turn: 0.9 }),
    ],
    bites: [{ at: [42, -40, 40], half: [22, 10, 11], turn: 0.2 }, { at: [-44, -46, 40], half: [20, 12, 11], turn: -0.2 }, { at: [10, -52, -38], half: [24, 15, 16], turn: 0.3 }],
    seats: [{ at: [-18, 5], y: 3, r: 23 }, { at: [50, 6], y: 6, r: 9 }],
  },
  /** The keep: one deep fang far to the left under a high shelf, a short broad one to the right, and a stand of crags between them. */
  keep: {
    seed: 9151, scale: 1.4, cell: 0.9, error: 0.7, turn: 0.2, tiers: 18, tone: [0.1, 0.02], hills: 0.8, ragged: 0.7,
    lumps: [
      hang(-30, 2, 28, 18, 24, 56, { turn: 0.1, wall: 0.3, power: 0.7, tip: [-8, 2], foot: 0.35 }),
      hang(36, 4, 26, 12, 20, 30, { top: -4, turn: -0.15, wall: 0.45, power: 0.6, tip: [6, -2], foot: 0.55 }),
      hang(72, 8, 8, 5, 12, 20, { top: -9, turn: 0.5, wall: 0.3, power: 0.8, tip: [-6, 0] }),
      ...roots(91, 5, { at: [-38, 0], wide: [24, 20], deep: 126, tip: [-14, 4], thick: 27, turn: 0.1, power: 1.05 }),
      ...roots(94, 4, { at: [38, 2], wide: [24, 14], deep: 62, tip: [10, -3], thick: 17, turn: -0.15, foot: 0.45 }),
      head(2, -18, 2.5, 2, 9, 74, { turn: 0.7, skirt: 16 }), head(-12, -22, 2, 1.5, 6.5, 45, { turn: 1.8, skirt: 17 }), head(15, -16, 2, 1.5, 5.5, 34, { turn: 0.3, skirt: 17 }), head(-62, -10, 1.5, 1.2, 4.5, 17, { turn: 1.2 }),
    ],
    bites: [{ at: [8, -46, 30], half: [22, 20, 14], turn: 0.1 }, { at: [-56, -30, 34], half: [15, 10, 10], turn: -0.3 }],
    seats: [{ at: [-30, 5], y: 2, r: 9 }, { at: [34, 6], y: 0, r: 15 }, { at: [52, -2], y: 0, r: 5 }],
  },
  /** A boat of stone, long and low: its keel broken along its length, a bow that climbs, a crag for its stern, and pines in a row on its deck. */
  boat: {
    seed: 7433, scale: 0.8, cell: 0.48, error: 0.32, turn: 0.05, tiers: 13, tone: [-0.15, 0], hills: 0.6, wander: 0.7,
    lumps: [
      hang(-2, 0, 40, 5, 13, 28, { turn: 0.02, wall: 0.22, power: 0.55, tip: [-3, 0], foot: 0.5 }),
      hang(-48, -1, 9, 4, 11, 27, { top: 3, wall: 0.26, power: 0.6, tip: [11, 0], foot: 0.3 }),
      hang(47, 1, 10, 3, 9, 23, { top: 4, turn: 0.03, wall: 0.28, power: 0.6, tip: [-11, 0], foot: 0.3 }),
      hang(65, 2, 6, 2, 6.2, 18, { top: 11, turn: 0.06, wall: 0.3, power: 0.65, tip: [-10, 0] }),
      hang(77, 3, 3.4, 1.2, 3.6, 14, { top: 19, soil: 0, turn: 0.1, wall: 0.3, power: 0.8, tip: [-7, 0], dome: 5, crown: 2, tops: 2, sides: 2 }),
      root(-20, 0, 9, -13, 27, { foot: 0.45, tip: [4, 0] }), root(12, 1, 8, -13, 23, { foot: 0.5 }), root(-38, 1, 7.5, -10, 22, { foot: 0.35, tip: [5, 0] }), root(32, 0, 6.5, -9, 17, { foot: 0.4, tip: [-4, 0] }),
      head(-60, -2, 2.5, 1.6, 5.5, 23, { turn: 0.3, skirt: 18 }), head(-52, -6, 1.6, 1, 3.8, 14, { turn: 1.4, skirt: 18 }), head(-64, 5, 1.4, 1, 3.2, 10, { turn: 2.2 }),
    ],
    bites: [{ at: [22, -19, 13], half: [15, 6, 8], turn: 0.1 }, { at: [-32, -20, -14], half: [13, 7, 8], turn: 0.2 }],
    seats: [{ at: [-34, 1], y: 2.5, r: 6 }],
    row: { from: [-20, 0], to: [58, 2], n: 9 },
  },
  /** The sickle of the moon on its back: a hollow with trees in the middle, and at both ends the rock runs up into a horn. */
  crescent: {
    seed: 2711, scale: 0.85, cell: 0.48, error: 0.33, turn: -0.2, tiers: 14, tone: [0.1, 0.02], hills: 0.6, wander: 0.6,
    lumps: [
      hang(0, 0, 17, 8, 16, 42, { wall: 0.12, power: 0.55, tip: [2, 0], foot: 0.25 }),
      hang(-29, 0, 8, 6, 13, 37, { top: 5, turn: 0.1, wall: 0.16, power: 0.6, tip: [12, 0], foot: 0.2 }),
      hang(30, 1, 8, 6, 12, 35, { top: 6, turn: -0.1, wall: 0.16, power: 0.6, tip: [-12, 0], foot: 0.2 }),
      hang(-48, 1, 4, 4, 9.5, 37, { top: 21, wall: 0.2, power: 0.65, tip: [14, 0], foot: 0.2, sides: 3 }),
      hang(48, 2, 4, 4, 8.5, 34, { top: 20, wall: 0.2, power: 0.65, tip: [-13, 0], foot: 0.2, sides: 3 }),
      hang(-60, 2, 2.2, 2.6, 7, 40, { top: 42, soil: 0, wall: 0.55, power: 0.75, tip: [10, 0], sides: 2, dome: 9, crown: 9, tops: 3, foot: 0.4 }),
      hang(59, 3, 2.2, 2.2, 6.4, 34, { top: 36, soil: 0, wall: 0.55, power: 0.75, tip: [-9, 0], sides: 2, dome: 9, crown: 8, tops: 3, foot: 0.4 }),
      hang(-67, 3, 1.4, 1.6, 4.6, 40, { top: 60, soil: 0, wall: 0.7, power: 0.8, tip: [7, 0], sides: 1.4, dome: 7, crown: 9, tops: 2, foot: 0.6 }),
      hang(65.5, 4, 1.3, 1.4, 4.2, 34, { top: 50, soil: 0, wall: 0.7, power: 0.8, tip: [-6, 0], sides: 1.2, dome: 7, crown: 8, tops: 2, foot: 0.6 }),
      hang(-71, 3, 0.7, 0.8, 2.6, 26, { top: 72, soil: 0, wall: 0.8, power: 0.8, tip: [3, 0], sides: 0.8, dome: 5, crown: 8, tops: 1, foot: 0.7 }),
    ],
    bites: [{ at: [14, -27, 18], half: [12, 7, 9], turn: 0.2 }, { at: [-24, -22, -15], half: [11, 8, 8], turn: -0.2 }],
    seats: [{ at: [2, 2], y: 1, r: 7 }],
  },
  /** An eye of stone: its middle has broken out, and in the hole, on the lower lip, stands one old pine. */
  eye: {
    seed: 8537, scale: 0.85, cell: 0.48, error: 0.34, turn: -0.5, tiers: 16, tone: [0.2, 0.03], wander: 0.7,
    lumps: [
      hang(0, 0, 26, 7, 13, 25, { wall: 0.5, power: 0.5, foot: 0.7 }),
      hang(-31, 0, 6, 6, 11.5, 80, { top: 3, wall: 0.46, power: 0.75, tip: [16, 0], foot: 0.4 }),
      hang(30, 1, 5, 5, 10.5, 70, { top: -5, wall: 0.5, power: 0.75, tip: [-15, 0], foot: 0.4 }),
      hang(-2, 0, 21, 7, 11, 34, { top: -51, soil: 0, wall: 0.3, power: 0.95, tip: [-5, 0], foot: 0.2, dome: 9, crown: 1, tops: 1 }),
      root(-11, 1, 10, -56, 58, { tip: [2, 1] }), root(9, -1, 8, -56, 38, { tip: [-3, 0], foot: 0.3 }),
      head(-32, -4, 2.5, 1.5, 5.5, 27, { turn: 0.3, skirt: 20 }), head(-22, -8, 1.5, 1, 4, 13, { turn: 1.2 }), head(30, -4, 2, 1.2, 4, 9, { turn: 0.8, skirt: 20 }),
    ],
    bites: [{ at: [-1, -33, 0], half: [20, 17, 40], turn: 0.08 }],
    seats: [{ at: [6, 1], y: 1, r: 5 }],
    /** Where its pine stands: right, up, forward, and how tall it is. */
    pine: [2, -51, 1, 30],
  },
  /** Round and full like a peach: it bulges out under a grown dome, and nothing hangs from it. */
  peach: {
    seed: 3119, scale: 0.9, cell: 0.52, error: 0.38, turn: 0.4, tiers: 11, tone: [0, 0.03], hills: 0.8, wander: 0.5, ragged: 0.25,
    lumps: [
      hang(0, 0, 6, 5, 23, 52, { top: 6, wall: 0.4, power: 0.5, tip: [1, -1] }),
      hang(0, 1, 7, 6, 32, 58, { top: -7, wall: 0.16, power: 0.46, tip: [1, -2], sides: 4, dome: 14, crown: 6 }),
      head(-5, -4, 5, 4, 11, 24, { turn: 0.4, skirt: 34, dome: 14, crown: 8 }), head(7, -12, 2, 1.5, 5, 14, { turn: 1.3, skirt: 26 }),
    ],
    bites: [{ at: [26, -34, 22], half: [11, 8, 9], turn: 0.4 }, { at: [-30, -30, 12], half: [8, 12, 9], turn: 0.1 }],
    seats: [{ at: [10, 15], y: 2, r: 5.5 }],
  },
  /** A bowl: crags stand round a hollow that holds a tarn; its water leaves over the rim. Below it goes down in three great steps. */
  bowl: {
    seed: 9617, scale: 1.15, cell: 0.65, error: 0.45, turn: 0.2, tiers: 18, tone: [-0.05, 0], hills: 0.7, ragged: 0.6,
    lumps: [
      hang(-3, 0, 16, 13, 32, 84, { wall: 0.18, power: 0.9, tip: [-6, 2], foot: 0.2 }),
      hang(-31, 18, 7, 5, 15, 34, { top: 1, wall: 0.24, power: 0.95, tip: [7, -4] }),
      ...roots(97, 5, { at: [-24, 8], wide: [22, 24], deep: 98, tip: [-6, 7], thick: 19, foot: 0.5, power: 0.8 }),
      ...roots(98, 5, { at: [10, -12], wide: [24, 20], deep: 74, tip: [-5, -4], thick: 18, foot: 0.45 }),
      ...roots(99, 3, { at: [28, 16], wide: [14, 14], deep: 46, tip: [-4, 3], thick: 13, foot: 0.5 }),
      head(-14, -32, 4, 2, 7, 47, { turn: 0.2, skirt: 20 }), head(5, -37, 3, 1.5, 5.5, 31, { turn: 0.5, skirt: 20 }), head(-33, -20, 3, 2, 5.5, 26, { turn: 1.2, skirt: 20 }), head(26, -29, 2, 1.5, 5, 17, { turn: 0.9 }), head(-45, 14, 2, 1.5, 4.5, 10, { turn: 2.1 }), head(41, -9, 2, 1.5, 4, 8, { turn: 1.6 }),
    ],
    bites: [{ at: [-22, -28, 36], half: [18, 10, 12], turn: 0.4 }, { at: [32, -30, 18], half: [13, 11, 12], turn: -0.3 }, { at: [18, 1.8, 40], half: [3.6, 3.2, 12], turn: 0.35 }, { at: [12, -60, 30], half: [13, 14, 10], turn: 0.5 }],
    seats: [{ at: [-17, 9], y: 3, r: 6 }],
    pools: [{ at: [13, 17], half: [15, 12], level: 0.2, deep: 2.2 }],
  },
  /** A fragment, twenty metres across, for the steps between the great ones. */
  crumb: {
    seed: 1123, scale: 0.34, cell: 0.2, error: 0.11, turn: 0.5, tiers: 17, tone: [0.1, 0.03],
    lumps: [
      hang(0, 0, 3.6, 1.6, 6.2, 14, { turn: 0.4, wall: 0.2, power: 0.95, tip: [2, -1], dome: 3, crown: 0.8, tops: 0.5, sides: 1.6 }),
      ...roots(71, 6, { wide: [9.4, 7], deep: 25, tip: [4, -2], thick: 4.8, turn: 0.4, foot: 0.4 }),
      head(-4.6, -1.6, 0.8, 0.5, 1.7, 6.5, { turn: 0.5, skirt: 20 }), head(-1.6, -4, 0.6, 0.4, 1.3, 3.2, { turn: 1.5 }),
    ],
    bites: [{ at: [4.4, -5, 5], half: [4, 2.6, 4], turn: 0.3 }],
  },
  /** A splinter that leans: half as wide as it is long, grass on its end. */
  shard: {
    seed: 1217, scale: 0.34, cell: 0.2, error: 0.11, turn: 1.3, tiers: 20, tone: [-0.1, 0], lean: [-0.25, 0.08],
    lumps: [
      hang(0, 0, 2.6, 1, 4.4, 18, { turn: -0.2, wall: 0.45, power: 0.8, tip: [5, -1.5], dome: 3, crown: 1, tops: 0.8, sides: 1.6, foot: 0.4 }),
      ...roots(73, 4, { at: [0.5, 0], wide: [5, 3.6], deep: 36, tip: [12, -3.6], thick: 3.9, turn: -0.2, foot: 0.3 }),
      head(-3.2, 0.4, 0.7, 0.4, 1.5, 4.6, { turn: 0.8, skirt: 20 }),
    ],
    bites: [{ at: [-3.4, -9, 2.4], half: [2.6, 4, 2.4], turn: 0.2 }],
  },
  /** A leaf of the ground: thirty metres of turf on a slab no thicker than a house, a stepping stone. */
  leaf: {
    seed: 1291, scale: 0.36, cell: 0.21, error: 0.12, turn: 0.3, tiers: 10, tone: [0.05, 0.02], hills: 0.8,
    ragged: 0.5,
    lumps: [
      hang(0, 0, 8.4, 3.6, 6.4, 8, { turn: 0.1, wall: 0.2, power: 0.5, tip: [0.6, 0.4], dome: 3, crown: 0.8, tops: 0.5, sides: 1.8, foot: 0.5 }),
      hang(10.5, 1.5, 2.4, 1.2, 3.2, 5, { top: -1.6, wall: 0.3, power: 0.7, tip: [-2, 0], dome: 2, crown: 0.6, tops: 0.4, sides: 1 }),
      root(1.4, 0.6, 3.2, -3, 8.5, { foot: 0.5 }), root(-6, -1, 2.6, -3, 6.5, { foot: 0.4 }), root(7, 0.6, 2.2, -3, 5.5),
      head(-9.4, -2.2, 0.9, 0.6, 1.9, 5, { turn: 0.5, skirt: 20 }), head(-7.4, -4, 0.6, 0.4, 1.3, 2.6, { turn: 1.6 }),
    ],
    bites: [{ at: [5, -4.6, 5], half: [4.6, 2, 3], turn: 0.2 }],
  },
  /** A block of the walls themselves: upright, two steps of grass on top, its foot broken straight off, a cave in its side. */
  block: {
    seed: 6121, scale: 0.8, cell: 0.45, error: 0.3, turn: 0.15, tiers: 21, tone: [-0.05, 0.04], lean: [0.04, 0.03],
    lumps: [
      hang(-3, -2, 12, 8, 11, 66, { turn: 0.2, wall: 0.62, power: 0.7, tip: [-4, 2], foot: 0.55 }),
      hang(14, 6, 6, 4, 8, 44, { top: -12, turn: 0.7, wall: 0.5, power: 0.8, tip: [-5, -2], foot: 0.4 }),
      ...roots(37, 3, { at: [-4, -1], wide: [15, 11], deep: 74, tip: [-5, 3], thick: 13, turn: 0.2, foot: 0.65 }),
      head(-14, -8, 2, 1.2, 4, 15, { turn: 0.4, skirt: 20 }), head(-6, -12, 1.4, 1, 3, 7, { turn: 1.6 }),
    ],
    bites: [{ at: [18, -34, 12], half: [9, 11, 8], turn: 0.5 }, { at: [-20, -40, 4], half: [6, 15, 7], turn: 0.1 }],
    seats: [{ at: [3, 2], y: 1.2, r: 5 }],
  },
  /** Stones that have broken off and hover beside it, four metres across. */
  chip: { seed: 1371, scale: 0.2, cell: 0.13, error: 0.07, tone: [0.1, 0.05], egg: [2.2, 1.6, 1.8], lumps: [] },
  slab: { seed: 1463, scale: 0.2, cell: 0.13, error: 0.07, tone: [-0.1, 0.02], egg: [1.7, 1.9, 1.4], lumps: [] },
};

/** What a body fills: low and high corner, with room for its blocks. */
export function boxOf(b) {
  if (b.box) return b.box;
  if (b.egg) return [b.egg.map((v) => -1.6 * v), b.egg.map((v) => 1.6 * v)];
  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  const more = 9 * (b.scale ?? 1);
  for (const l of b.lumps) {
    const r = Math.hypot(l.ex, l.ez) + l.r + more + (l.hangs ? 0 : 0.01 * l.skirt * 30);
    const reach = [[l.x, l.z], [l.x + l.tx, l.z + l.tz]];
    for (const [x, z] of reach) {
      lo[0] = Math.min(lo[0], x - r);
      hi[0] = Math.max(hi[0], x + r);
      lo[2] = Math.min(lo[2], z - r);
      hi[2] = Math.max(hi[2], z + r);
    }
    lo[1] = Math.min(lo[1], l.hangs ? l.top - l.deep * 1.5 - 2 : 0);
    hi[1] = Math.max(hi[1], l.top + more);
  }
  return [lo, hi];
}

/** A body in the words of body.c. */
export function specOf(b) {
  const [lo, hi] = boxOf(b);
  const n = (...v) => v.map((x) => Number(x).toFixed(4)).join(" ");
  return [
    `seed ${b.seed}`, `scale ${b.scale ?? 1}`, `cell ${b.cell}`, `turn ${b.turn ?? 0}`, `lean ${n(...(b.lean ?? [0, 0]))}`, `tiers ${b.tiers ?? 26}`,
    `hills ${b.hills ?? 1}`, `ragged ${b.ragged ?? 1}`, `wander ${b.wander ?? 1}`, `tone ${n(...(b.tone ?? [0, 0]))}`, `box ${n(...lo, ...hi)}`,
    ...(b.chart ? [`chart ${n(...b.chart)}`] : []), ...(b.ice ? ["frozen 1"] : []), ...(b.egg ? [`egg ${n(...b.egg)}`] : []),
    ...(b.peaks ?? []).map((p) => `peak ${n(...p)}`),
    ...b.lumps.map((l) => `lump ${l.hangs} ${l.soil} ${n(l.x, l.z, l.ex, l.ez, l.r, l.turn, l.top, l.deep, l.wall, l.power, l.tx, l.tz, l.crown, l.dome, l.tops, l.sides, l.skirt, l.foot)}`),
    ...(b.bites ?? []).map((c) => `bite ${n(...c.at, ...c.half, c.turn ?? 0)}`),
    ...(b.seats ?? []).map((c) => `seat ${n(...c.at, c.y, c.r)}`),
    ...(b.pools ?? []).map((c) => `pool ${n(...c.at, ...c.half, c.level, c.deep)}`),
  ].join("\n") + "\n";
}
