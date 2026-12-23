/**
 * Everything that hangs in the wind and is worked out as cloth: banners, flags, ribbons (passes/cloth.ts does it on the
 * card). scripts/stage/cloth.mjs lays their meshes flat, so that a vertex says where on the cloth it lies, and gives every
 * one that hangs somewhere a number of its own; the kind of cloth a mesh is made of is its place in CLOTHS.
 *
 * A cloth's own plan: x along the edge it is tied by, y from there towards its free end (0 to minus its length), z out of
 * its face. Metres.
 */
export interface ClothKind {
  name: string;
  /** Points across it, and metres from one row of points to the next. */
  across: number;
  row: number;
  /** Every how many-th point of the edge is tied. */
  tied: number;
  /** How far apart the ties are, as a part of how far apart they were sewn on: less than 1 and it falls in folds. */
  gather: number;
  /** Kilograms a square metre. Old silk, two layers and a hem. */
  weight: number;
  /** How much of the wind reaches it: 1 on open ground. */
  open: number;
  /** Width of its free end as a part of the tied one. */
  end?: number;
  /** The pole it hangs by, in its own plan: x, z and how near the cloth comes to its middle. `beside`: x counts from the cloth's edge, towards minus x. Where a cloth hangs turned round (Instance.phase is -1), so does its pole. */
  pole?: { x: number; z: number; thick: number; beside?: boolean };
  /** It is tied round a post: how far off the post's middle, each one says for itself (Instance.phase). */
  post?: boolean;
  /** The ground lies this far under its ties. */
  ground?: number;
}

export const CLOTHS: ClothKind[] = [
  // The arena: laced to its arm at nine places (arena_kit.py arm_geo), the pole behind it, on the side the wind comes from.
  { name: "arena", across: 17, row: 0.3, tied: 2, gather: 0.92, weight: 0.78, open: 0.84, pole: { x: 0, z: 0.13, thick: 0.13 }, ground: 9.6 },
  // Gate, mission hall and forge court: five hooks, much closer together than the cloth is wide. The pole stands at its side.
  { name: "gate", across: 17, row: 0.25, tied: 4, gather: 0.76, weight: 0.45, open: 0.85, pole: { x: 0.24, z: 0, thick: 0.12, beside: true }, ground: 8.6 },
  { name: "mission", across: 17, row: 0.25, tied: 4, gather: 0.76, weight: 0.45, open: 0.9, pole: { x: 0.24, z: 0, thick: 0.12, beside: true }, ground: 9.4 },
  { name: "court", across: 17, row: 0.25, tied: 4, gather: 0.76, weight: 0.45, open: 0.85, pole: { x: 0.24, z: 0, thick: 0.12, beside: true }, ground: 8 },
  // The five flags of the formation, laced to a yard.
  { name: "element", across: 17, row: 0.31, tied: 2, gather: 0.95, weight: 0.5, open: 1, pole: { x: 0.35, z: 0.12, thick: 0.18, beside: true }, ground: 12.9 },
  // 令旗: a pennant on its staff, hoisted by its side. Light, and high in the draught of the fires, or nobody would read it.
  { name: "command", across: 17, row: 0.16, tied: 2, gather: 0.99, weight: 0.2, open: 2.2, end: 0.3 },
  // Ribbons: three points wide. Tied in a knot, so they start narrow.
  { name: "ribbon", across: 3, row: 0.26, tied: 1, gather: 0.55, weight: 0.2, open: 1.6 },
  { name: "bell-ribbon", across: 3, row: 0.2, tied: 1, gather: 0.5, weight: 0.15, open: 1.75 },
  { name: "streamer", across: 3, row: 0.13, tied: 1, gather: 0.45, weight: 0.22, open: 1.05 },
  { name: "rag", across: 3, row: 0.16, tied: 1, gather: 0.7, weight: 0.24, open: 0.85, post: true },
];

/** Most points one cloth may have: two rows of four numbers for each must fit into a workgroup's 16 KB on every card. */
export const MOST_POINTS = 500;
/** Cloths there is room for, and rows of four numbers for all their points together (see blockOf). */
export const MAX_CLOTHS = 176;
export const CLOTH_ROOM = 150_000;

/** Points across and along a cloth of this length. */
export function gridOf(kind: ClothKind, long: number): [number, number] {
  const most = Math.floor(MOST_POINTS / kind.across);
  return [kind.across, Math.max(8, Math.min(most, Math.round(long / kind.row) + 1))];
}

/**
 * How a cloth lies in the buffer: its points now and a frame ago, each with a border of one point all round (the surface
 * shader reads four by four without asking where the cloth ends), then their speeds.
 */
export function blockOf([nx, ny]: readonly [number, number]) {
  const page = (nx + 2) * (ny + 2);
  return { now: 0, before: page, speed: page * 2, size: page * 2 + nx * ny };
}

/** A thread that keeps two points apart, for every place on the cloth. */
export interface Hold {
  /** From a point to the one it is held to. */
  step: readonly [number, number];
  /** The threads of one turn share no point, so they can all be pulled at once: every thread is in turn 0 or turn 1. */
  turn: 0 | 1;
  kind: "along" | "across" | "slant" | "bend";
}
/** One round. What carries the weight comes last. */
const ROUND: readonly (readonly [Hold["step"], Hold["kind"]])[] = [
  [[2, 0], "bend"],
  [[0, 2], "bend"],
  [[1, 1], "slant"],
  [[-1, 1], "slant"],
  [[1, 0], "across"],
  [[0, 1], "along"],
];
export const HOLDS: readonly Hold[] = ROUND.flatMap(([step, kind]) => [{ step, kind, turn: 0 as const }, { step, kind, turn: 1 as const }]);

const spanOf = (h: Hold) => ({ level: h.step[1] === 0, reach: Math.max(Math.abs(h.step[0]), h.step[1]) });
/** The k-th thread of a turn: the point it starts at, or null where it would leave the cloth. wgsl/cloth.ts does the same. */
export function threadAt(h: Hold, k: number, nx: number, ny: number): [number, number] | null {
  const { level, reach } = spanOf(h);
  const lanes = level ? ny : nx;
  const lane = k % lanes;
  const m = Math.floor(k / lanes);
  const own = h.turn * reach + (m % reach) + Math.floor(m / reach) * 2 * reach;
  const [i, j] = level ? [own, lane] : [lane, own];
  const [a, b] = [i + h.step[0], j + h.step[1]];
  return a < 0 || a >= nx || b >= ny ? null : [i, j];
}
/** How many k there are to try. */
export function threadsOf(h: Hold, nx: number, ny: number): number {
  const { level, reach } = spanOf(h);
  return (level ? ny : nx) * Math.ceil((level ? nx : ny) / (2 * reach)) * reach;
}

/** A picture that took longer than this counts as this long: then the cloth falls behind the clock, but it does not tear. */
export const LONGEST_S = 0.05;
/** Small steps through the time since the last picture: about `rate` a second, never more than `most` a picture. */
export function stepsFor(dt: number, rate = 480, most = 12): { count: number; step: number } {
  if (!(dt > 0)) return { count: 0, step: 0 };
  const t = Math.min(dt, LONGEST_S);
  const count = Math.max(1, Math.min(most, Math.ceil(t * rate - 0.01)));
  return { count, step: t / count };
}

/** Farther from the eye than this (metres) a cloth of this length stands still: its waves are smaller there than anyone sees. */
export const wakesAt = (long: number, share = 1) => Math.max(45, long * 48) * share;
