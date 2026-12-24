import type { Vec3 } from "../gpu/math";
import { BREATH_S, type Hands, type Stretch, type Tapped } from "../wgsl/touch";
import { ANSWERS, type AnswerName } from "./answers";
import { FORGE_FIRE, FORMATION_RING, type FxEntry } from "./fx";
import { stopOf } from "./layout";
import { after, around, MOVERS, moverRows, type Move, type Mover, type Rows } from "./movers";

/**
 * What the visitor's hand does to things the page moves itself: solid things (movers), fires, lamps, the qi wheel. The
 * shaders answer from the same taps by themselves (wgsl/answers.ts).
 *
 * Every kick is a plain function of the seconds since the tap. It begins at nothing, ends at nothing within the answer's
 * own time (answers.ts), and two taps add up, so nothing jumps, nothing is stored and nothing can hang.
 */
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const RAD = Math.PI / 180;
const lastsOf = (name: AnswerName) => ANSWERS.find((a) => a.name === name)!.lasts;
/** Something that hangs and was struck: out and back, less each time, still at `end`. */
export const ringing = (age: number, period: number, damp: number, end: number) =>
  age <= 0 || age >= end ? 0 : Math.sin((age / period) * Math.PI * 2) * Math.exp(-damp * age) * (1 - smooth(end * 0.6, end, age));
const sum = (taps: readonly Tapped[], of: (t: Tapped) => number) => taps.reduce((s, t) => s + of(t), 0);

// ---- the mission hall's bell

/** The bell and its log swing round lines that run this way; to its plus side a hanging thing goes towards the bell. */
const BELL_LINE: Vec3 = [-0.6347, 0, -0.7727];
const BELL_HOOK: Vec3 = [-126.252, 149.55, -642.565];
const LOG_HOOK: Vec3 = [-124.436, 149.4, -644.057];
const WAIT = ANSWERS.find((a) => a.name === "BELL")!.wait!;
/** The log's swing in degrees: drawn back, let go, it strikes at 0 and bounces off. */
export function logSwing(age: number): number {
  const u = (age + WAIT) / WAIT;
  if (u <= 0) return 0;
  if (u < 0.62) return -24 * smooth(0, 0.62, u);
  if (age < 0) return -24 + 31 * ((u - 0.62) / 0.38) ** 2;
  return 7 * Math.exp(-5 * age) - 15 * ringing(age, 2.6, 0.55, lastsOf("BELL"));
}
/** And the bell's: heavy, it gives way to the blow and swings on. */
export const bellSwing = (age: number) => 11 * ringing(age, 3.1, 0.38, lastsOf("BELL"));

// ---- the jade slips

/** The row they hang in, and how fast a touch runs along it (m/s). */
const ROW: Vec3 = [0.7325, 0, -0.6807];
const FACE: Vec3 = [0.6807, 0, 0.7325];
export const CHIME_SPEED = 8.5;
const HOOKS = MOVERS.flatMap((m) => (m.name.startsWith("scroll-slip-") ? [(m.moves[0] as Extract<Move, { kind: "swing" }>).at] : []));
const alongRow = (q: Vec3) => q[0] * ROW[0] + q[2] * ROW[2];
/** The place on the slips that is nearest to one beside them: whoever taps the pavilion sounds them from its end on. */
export function onRow(p: Vec3): Vec3 {
  const best = HOOKS.reduce((a, b) => (Math.abs(alongRow(b) - alongRow(p)) < Math.abs(alongRow(a) - alongRow(p)) ? b : a));
  return [best[0], Math.min(best[1], Math.max(best[1] - 10, p[1])), best[2]];
}
const MID = HOOKS.reduce((s, h) => s.map((v, k) => v + h[k] / HOOKS.length) as Vec3, [0, 0, 0] as Vec3);
const [ROW_FROM, ROW_TO] = [alongRow(HOOKS[0]), alongRow(HOOKS[HOOKS.length - 1])].sort((x, y) => x - y);
/** Where a ray goes through the sheet the slips hang in, or null. */
function onSheet(origin: Vec3, dir: readonly number[]): { at: Vec3; distance: number } | null {
  const facing = dir[0] * FACE[0] + dir[2] * FACE[2];
  if (Math.abs(facing) < 0.1) return null;
  const distance = ((MID[0] - origin[0]) * FACE[0] + (MID[2] - origin[2]) * FACE[2]) / facing;
  return distance > 0 ? { at: origin.map((v, k) => v + dir[k] * distance) as Vec3, distance } : null;
}
/**
 * The row of slips as one sheet: where a ray meets it, or null. They hang with gaps, and a pointer that goes along them would
 * else be over a slip and over the cloud behind them by turns.
 */
export function rowUnder(origin: Vec3, dir: Vec3): { at: Vec3; distance: number } | null {
  const hit = onSheet(origin, dir);
  if (!hit) return null;
  const [along, down] = [alongRow(hit.at), MID[1] - hit.at[1]];
  return along > ROW_FROM - 1 && along < ROW_TO + 1 && down > 0 && down < 10 ? hit : null;
}
/**
 * The page tells of the pointer every 60 ms, so the end of its way is that old when the scene hears of it. What it stirs follows
 * that much later, or it would begin in the middle of its movement, at a blow.
 */
export const STROKE_LAG = 0.08;
/** How long what a stroke stirs may take: then its row is gone. */
export const STROKE_S = BREATH_S - STROKE_LAG;
/** Seconds since a stroke has reached the slip on a hook, and how fast it went by (m/s). Null: not yet, or it went by at another level or not at all. */
export function brushed(hook: Vec3, s: Stretch, seconds: number): { since: number; speed: number } | null {
  const [from, to] = [onSheet(s.eye, s.from), onSheet(s.eye, s.to)];
  if (!from || !to) return null;
  const [a, b] = [alongRow(from.at), alongRow(to.at)];
  const k = (alongRow(hook) - a) / (b - a);
  // Each hook belongs to one stretch, or those at the joints would be struck twice.
  if (!(k >= 0 && k < 1)) return null;
  const high = from.at[1] + (to.at[1] - from.at[1]) * k;
  const since = seconds - s.since - (s.second - s.since) * k - STROKE_LAG;
  return since < 0 || high > hook[1] + 1 || high < hook[1] - 11 ? null : { since, speed: Math.abs(b - a) / Math.max(s.second - s.since, 1e-3) };
}
/** How far a slip has turned about its cord and swung off the row, degrees. */
export function slipKick(hook: Vec3, hands: Hands): { turn: number; swing: number } {
  let [turn, swing] = [0, 0];
  for (const { age, at } of hands.taps("CHIMES")) {
    const far = Math.abs((hook[0] - at[0]) * ROW[0] + (hook[2] - at[2]) * ROW[2]);
    const since = age - far / CHIME_SPEED;
    // Whoever is reached last still has to come to rest within the answer's time.
    const end = Math.min(4.6, lastsOf("CHIMES") - far / CHIME_SPEED);
    turn += 44 * ringing(since, 1.5, 0.75, end);
    swing += 9 * ringing(since, 2.1, 0.6, end);
  }
  for (const s of hands.strokes) {
    const by = brushed(hook, s, hands.seconds);
    if (!by) continue;
    // Its row lasts no longer than a breath: by then the slip hangs still again. A slow hand hardly stirs it.
    const hard = Math.min(1, by.speed / 7);
    turn += 32 * hard * ringing(by.since, 0.85, 1.7, STROKE_S);
    swing += 7.5 * hard * ringing(by.since, 1.0, 1.5, STROKE_S);
  }
  return { turn: Math.max(-60, Math.min(60, turn)), swing: Math.max(-16, Math.min(16, swing)) };
}

// ---- the library's books

const PAGODA: Vec3 = [132.128, 165, -768.632];
/** How far a group of books has gone round the pagoda (radians, the way they climb) and how much higher it flies (metres). */
export function whirl(taps: readonly Tapped[], group: number): { turn: number; lift: number } {
  let [turn, lift] = [0, 0];
  for (const { age } of taps) {
    const u = Math.min(1, Math.max(0, (age - group * 0.22) / 5.9));
    const e = u * u * u * (u * (6 * u - 15) + 10);
    // A whole turn is where they were, so the last picture of it is the first of what comes after.
    turn += e * Math.PI * 2;
    lift += (4.5 + group) * Math.sin(Math.PI * e) ** 2;
  }
  return { turn, lift };
}
const groupOf = (mover: string) => "abcd".indexOf(mover.slice(-1));

// ---- the abode's cranes

/** A bird on the wing: its middle and the line it flies along, as it was built (between the roots of its wings). */
function birdOf(name: string): { at: Vec3; ahead: Vec3 } {
  const [r, l] = ["r", "l"].map((side) => MOVERS.find((m) => m.name === `${name}-wing-${side}`)!.moves[0] as Extract<Move, { kind: "swing" }>);
  return { at: r.at.map((v, k) => (v + l.at[k]) / 2) as Vec3, ahead: r.axis };
}
const FLYING = { "abode-fly-a": birdOf("abode-fly-a"), "abode-fly-b": birdOf("abode-fly-b") };
/** Those that stand: hips and the line through them, for a bow, and how long after the call. */
const STANDING: Record<string, { at: Vec3; across: Vec3; after: number }> = {
  "abode-crane": { at: [188.861, 251.05, -1340.984], across: [0.931, 0, -0.365], after: 0.3 },
  "abode-crane-2": { at: [194.564, 251.1, -1340.745], across: [0.218, 0, -0.976], after: 0.9 },
};
const point = (m: Rows, p: Vec3) => [0, 4, 8].map((r) => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3]) as Vec3;
const line = (m: Rows, v: Vec3) => [0, 4, 8].map((r) => m[r] * v[0] + m[r + 1] * v[1] + m[r + 2] * v[2]) as Vec3;

function craneKick(m: Mover, calls: readonly Tapped[], seconds: number): Rows | null {
  const stands = STANDING[m.name];
  if (stands) {
    // Down, a moment's rest, up again, and once more, not so deep.
    const bow = sum(calls, ({ age }) => {
      const t = age - stands.after;
      return 34 * smooth(0, 0.8, t) * (1 - smooth(1.3, 2.2, t)) + 20 * smooth(2.3, 2.9, t) * (1 - smooth(3.3, 4.6, t));
    });
    return around(stands.at, stands.across, bow * RAD);
  }
  const name = m.name.slice(0, 11) as keyof typeof FLYING;
  const bird = FLYING[name];
  if (!bird) return null;
  const late = name === "abode-fly-b" ? 0.5 : 0;
  const now = moverRows(MOVERS.find((x) => x.name === name)!, seconds);
  const [at, ahead] = [point(now, bird.at), line(now, bird.ahead)];
  const more = (of: (t: number) => number) => sum(calls, ({ age }) => of(age - late));
  // It dips, beats its wings hard and climbs, leaning into the turn, then glides back down to its round.
  const high = more((t) => -0.9 * smooth(0, 0.5, t) * (1 - smooth(0.5, 1.2, t)) + 3.4 * smooth(0.6, 2.4, t) * (1 - smooth(3, 5.4, t)));
  const lean = more((t) => 26 * smooth(0.2, 1.1, t) * (1 - smooth(2.4, 4.8, t)));
  const beat = more((t) => 30 * Math.sin((t / 0.85) * Math.PI * 2) * smooth(0.1, 0.5, t) * (1 - smooth(2.6, 4.4, t)));
  let out = around(at, ahead, lean * RAD);
  const limb = /-(wing|hand)-([rl])$/.exec(m.name);
  if (limb) {
    const root = (MOVERS.find((x) => x.name === `${name}-wing-${limb[2]}`)!.moves[0] as Extract<Move, { kind: "swing" }>);
    // Each wing's own line runs so that plus is the same beat on both sides.
    out = after(out, around(point(now, root.at), line(now, root.axis), beat * RAD));
  }
  return after([1, 0, 0, 0, 0, 1, 0, high, 0, 0, 1, 0], out);
}

/** What the hand adds to where a mover is by itself, or null. */
export function kickOf(m: Mover, hands: Hands): Rows | null {
  if (m.name === "mission-bell" || m.name === "mission-log") {
    const taps = hands.taps("BELL");
    if (!taps.length) return null;
    const log = m.name === "mission-log";
    // Rung again while it still swings, the log does not fly any wider.
    const angle = Math.max(-26, Math.min(12, sum(taps, (t) => (log ? logSwing(t.age) : bellSwing(t.age)))));
    return around(log ? LOG_HOOK : BELL_HOOK, BELL_LINE, angle * RAD);
  }
  if (m.name.startsWith("scroll-slip-")) {
    const hook = (m.moves[0] as Extract<Move, { kind: "swing" }>).at;
    const { turn, swing } = slipKick(hook, hands);
    return turn || swing ? after(around(hook, ROW, swing * RAD), after(around(hook, FACE, swing * 0.25 * RAD), around(hook, [0, 1, 0], turn * RAD))) : null;
  }
  if (m.name.startsWith("library-spiral-")) {
    const taps = hands.taps("BOOKS");
    if (!taps.length) return null;
    const { turn, lift } = whirl(taps, groupOf(m.name));
    // A turn about the upright runs against the way they climb.
    return after([1, 0, 0, 0, 0, 1, 0, lift, 0, 0, 1, 0], around(PAGODA, [0, 1, 0], -turn));
  }
  if (m.name.startsWith("abode-")) {
    const calls = hands.taps("CRANE");
    return calls.length ? craneKick(m, calls, hands.seconds) : null;
  }
  return null;
}

// ---- fire and lamps

/** How high a stoked fire stands over its usual self, 0 to about 1: up at once, down in its own time, never evenly. */
export const flare = (age: number) =>
  age <= 0 ? 0 : smooth(0, 0.32, age) * (1 - smooth(1.1, 5.8, age)) * (1 + 0.10 * Math.sin(age * 5.3) + 0.07 * Math.sin(age * 9.1 + 1));
/** The push it gives the wheel of relics: how many times faster than usual the wheel wants to run. */
export const pushOf = (hands: Hands | null) => (hands ? Math.min(10, sum(hands.taps("FIRE"), ({ age }) => (age <= 0 ? 0 : 9 * smooth(0, 0.45, age) * Math.exp(-Math.max(0, age - 0.6) / 1.25) * (1 - smooth(5, 6, age))))) : 0);

/** The formation's light when the visitor calls it: seconds from one station to the next, both ways round, then into the middle. */
export const CALL = { step: 0.5, home: 1.0 };
const F = stopOf("formation");
/** Where a place on the ring lies, in stations from the first (0 to 8), as ringTurn in wgsl/fx.ts. */
export function ringTurn(p: Vec3): number {
  const station = (k: number) => {
    const a = (22.5 + 45 * k + F.yaw) * RAD;
    return [Math.cos(a) * FORMATION_RING, -Math.sin(a) * FORMATION_RING];
  };
  const [a, b, q] = [station(0), station(1), [p[0] - F.at[0], p[2] - F.at[2]]];
  const way = a[0] * b[1] - a[1] * b[0] > 0 ? 1 : -1;
  const turn = Math.atan2(way * (a[0] * q[1] - a[1] * q[0]), a[0] * q[0] + a[1] * q[1]) / (Math.PI * 2);
  return ((turn + 1) % 1) * 8;
}
/** Seconds since the called light came by a place on the ring; below 0 before. */
export function calledRing(tap: Tapped, turn: number): number {
  const from = Math.round(ringTurn(tap.at));
  return tap.age - Math.abs(((((turn - from) % 8) + 12) % 8) - 4) * CALL.step;
}

/** The skin of force over the formation, as a ball: its middle and its radius (scene/fx.ts). */
export const FORMATION_DOME = { at: F.at, radius: 48 };
/** Where a ray from the eye to a point first goes through the upper half of a ball; the point itself if it does not. */
export function onDome(eye: Vec3, to: Vec3, { at, radius }: { at: Vec3; radius: number }): Vec3 {
  const d = to.map((v, k) => v - eye[k]);
  const l = Math.hypot(...d) || 1;
  const o = eye.map((v, k) => v - at[k]);
  const b = (o[0] * d[0] + o[1] * d[1] + o[2] * d[2]) / l;
  const disc = b * b - (o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - radius ** 2);
  const s = disc > 0 ? -b - Math.sqrt(disc) : -1;
  const p = eye.map((v, k) => v + (d[k] / l) * s) as Vec3;
  return s > 0 && p[1] > at[1] ? p : to;
}

/** Lamps that answer: where they stand, which tap wakes them and how much brighter they get. */
const CAVE_DOOR: Vec3 = [196, 260, -1359];
const CENSER: Vec3 = [-100.6, 74, -204.5];
const near = (a: Vec3, b: Vec3, r: number) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < r;
/** How many times as bright as usual a lamp is. */
export function lampKick(at: Vec3, hands: Hands): number {
  let more = 0;
  if (near(at, FORGE_FIRE, 34)) {
    // The fire itself, and after it what stands round the court.
    const own = near(at, FORGE_FIRE, 4);
    more += sum(hands.taps("FIRE"), ({ age }) => (own ? 0.8 : 0.3) * flare(own ? age : age - 0.25));
  } else if (near(at, BELL_HOOK, 7)) {
    // The lamp under the bell: struck bronze flashes, and again each time it swings back.
    more += sum(hands.taps("BELL"), ({ age }) => (age <= 0 ? 0 : 5 * Math.exp(-age * 2.2) + 1.6 * Math.exp(-age * 0.7) * (1 - smooth(5, 8, age)) * (0.5 - 0.5 * Math.cos((age / 1.55) * Math.PI * 2))));
    return 1 + Math.min(more, 6);
  } else if (near(at, CENSER, 3)) {
    more += sum(hands.taps("CENSER"), ({ age }) => 1.8 * flare(age));
  } else if (near(at, CAVE_DOOR, 11)) {
    // Two knocks, and somebody turns the lamps up.
    more += sum(hands.taps("CAVE"), ({ age }) => 0.9 * smooth(0, 0.07, age) * Math.exp(-Math.max(0, age - 0.07) * 9) + 0.9 * smooth(0.26, 0.33, age) * Math.exp(-Math.max(0, age - 0.33) * 9) + 2.2 * smooth(0.45, 1.2, age) * (1 - smooth(2.4, 4.8, age)));
  } else if (near(at, F.at, 40)) {
    // The pillars one after the other, then the small sun they feed. The braziers between them burn as ever.
    const out = Math.hypot(at[0] - F.at[0], at[2] - F.at[2]);
    if (out > 2 && Math.abs(out - FORMATION_RING) > 2) return 1;
    more += sum(hands.taps("ARRAY"), (t) => {
      const since = out > 2 ? calledRing(t, ringTurn(at)) : t.age - 4 * CALL.step - CALL.home;
      return since <= 0 ? 0 : (out > 2 ? 6 : 1.2) * smooth(0, 0.15, since) * Math.exp(-since * 0.75) * (1 - smooth(6, 8, t.age));
    });
    return 1 + Math.min(more, 8);
  }
  return 1 + Math.min(more, 3);
}

/** What an entry of scene/fx.ts gets of it, as three numbers for the shader: a fire's flare, or how a thread of books has flown. */
export function fxKick(e: FxEntry, hands: Hands): [number, number, number] {
  if (e.kind === "qi" && e.books) {
    const taps = hands.taps("BOOKS");
    if (!taps.length) return [0, 0, 0];
    const { turn, lift } = whirl(taps, groupOf(e.books.mover));
    return [turn, lift, 0];
  }
  if (e.kind !== "flame" && e.kind !== "column" && e.kind !== "qi") return [0, 0, 0];
  const at: Vec3 = [e.at[0], FORGE_FIRE[1], e.at[2]];
  if (!near(at, FORGE_FIRE, 55)) return [0, 0, 0];
  // The furnaces of the hall breathe with the great fire, a moment later.
  const own = near(at, FORGE_FIRE, 2);
  return [Math.min(1.25, sum(hands.taps("FIRE"), ({ age }) => (own ? 1 : 0.7) * flare(own ? age : age - 0.5))), 0, 0];
}
