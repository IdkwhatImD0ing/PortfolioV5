import type { Vec3 } from "../../gpu/math";
import { answerCode } from "../../scene/answers";
import { seaTop } from "../../scene/layout";
import type { LifeEntry, LifeKind, LifeLook } from "../../scene/life";

/**
 * Turns the plain table of scene/life.ts into what the card reads, once: a list of things (their place in their
 * entry's own measure and four fixed random numbers) and a list of sources (an entry's numbers). Nothing here runs
 * per frame but `shownAt` and `fadeAt`.
 */
export const MAX_SOURCES = 160;
/** Thing in wgsl/life.ts. */
export const THING_BYTES = 32;
/** Source in wgsl/life.ts. */
export const SOURCE_BYTES = 96;
/** Metres a second the wind carries things by, for a strength of 1 in the moment's `wind`. */
export const WIND_SPEED = 2.4;

export type Shape =
  | "petal" | "petal-small" | "ginkgo" | "ginkgo-small" | "blade" | "leaf" | "slip" | "flake" | "koi"
  | "bird" | "crane" | "hawk" | "butterfly" | "dragonfly" | "ribbon" | "quad" | "lantern";
/** Which shader draws it. */
export type Way = "petal" | "wing" | "glow" | "smoke" | "lantern";

interface KindNumbers {
  /** As the constants in wgsl/life.ts. */
  code: number;
  way: Way;
  shape: Shape;
  span: [number, number];
  speed: number;
  life: number;
  tint: Vec3;
  /** Shows with reduced motion: all of it, or this share of it. */
  calm: number;
  /** Follows the camera, so it is never outside the picture. */
  follows?: boolean;
}
/** What an entry gets where it says nothing. Petals are drawn half as long again as real ones, or the lens would miss them. */
export const KINDS: Record<LifeKind, KindNumbers> = {
  petals: { code: 0, way: "petal", shape: "petal", span: [0.03, 0.045], speed: 0.95, life: 10, tint: [0.9, 0.62, 0.75], calm: 0 },
  drift: { code: 1, way: "petal", shape: "petal", span: [0.03, 0.048], speed: 0.62, life: 0, tint: [0.9, 0.62, 0.75], calm: 0, follows: true },
  fallen: { code: 2, way: "petal", shape: "petal-small", span: [0.034, 0.05], speed: 0, life: 0, tint: [0.95, 0.72, 0.81], calm: 1 },
  floating: { code: 3, way: "petal", shape: "petal-small", span: [0.034, 0.052], speed: 0, life: 0, tint: [0.93, 0.7, 0.79], calm: 1 },
  birds: { code: 4, way: "wing", shape: "bird", span: [0.95, 1.25], speed: 11, life: 0, tint: [0.035, 0.034, 0.038], calm: 0 },
  cranes: { code: 5, way: "wing", shape: "crane", span: [2.3, 2.5], speed: 9.5, life: 0, tint: [0.8, 0.79, 0.76], calm: 0 },
  butterflies: { code: 6, way: "wing", shape: "butterfly", span: [0.11, 0.15], speed: 1.1, life: 0, tint: [0.86, 0.78, 0.5], calm: 0 },
  fireflies: { code: 7, way: "glow", shape: "quad", span: [0.02, 0.03], speed: 0.25, life: 3.4, tint: [3.6, 4.6, 0.7], calm: 0.25 },
  dust: { code: 8, way: "glow", shape: "quad", span: [0.0025, 0.006], speed: 0.05, life: 0, tint: [1, 0.96, 0.88], calm: 0.15, follows: true },
  embers: { code: 9, way: "glow", shape: "quad", span: [0.01, 0.022], speed: 1.0, life: 2.8, tint: [9, 2.7, 0.42], calm: 0 },
  sparks: { code: 10, way: "glow", shape: "quad", span: [0.008, 0.016], speed: 5.5, life: 1.1, tint: [16, 7.5, 1.8], calm: 0 },
  smoke: { code: 11, way: "smoke", shape: "ribbon", span: [0.5, 0.9], speed: 0.75, life: 0, tint: [0.78, 0.76, 0.76], calm: 0 },
  swallows: { code: 12, way: "wing", shape: "bird", span: [0.3, 0.36], speed: 9, life: 0, tint: [0.03, 0.032, 0.045], calm: 0 },
  flush: { code: 13, way: "wing", shape: "bird", span: [0.24, 0.28], speed: 0, life: 30, tint: [0.2, 0.15, 0.11], calm: 0 },
  koi: { code: 14, way: "petal", shape: "koi", span: [0.55, 0.85], speed: 0.22, life: 0, tint: [0.75, 0.7, 0.62], calm: 1 },
  motes: { code: 15, way: "glow", shape: "quad", span: [0.02, 0.05], speed: 0.4, life: 26, tint: [2.6, 1.9, 0.8], calm: 0.3 },
  lanterns: { code: 16, way: "lantern", shape: "lantern", span: [1.15, 1.55], speed: 0.75, life: 180, tint: [1.2, 0.45, 0.085], calm: 1 },
  lights: { code: 18, way: "glow", shape: "quad", span: [0.5, 1.9], speed: 0, life: 0, tint: [10.5, 4.3, 1.02], calm: 1 },
  // What touches water, from its own clock (wgsl/water-events.ts). `start`: which stream; `lift`: how many share it.
  falls: { code: 19, way: "petal", shape: "petal", span: [0.085, 0.115], speed: 0, life: 0, tint: [0.96, 0.7, 0.8], calm: 0 },
  riser: { code: 20, way: "petal", shape: "koi", span: [0.8, 1.05], speed: 0, life: 0, tint: [0.75, 0.7, 0.62], calm: 0 },
  dips: { code: 21, way: "wing", shape: "dragonfly", span: [0.22, 0.26], speed: 0, life: 0, tint: [0.07, 0.3, 0.34], calm: 0 },
  drips: { code: 22, way: "glow", shape: "quad", span: [0.035, 0.045], speed: 0, life: 0, tint: [2.2, 2.3, 2.5], calm: 0 },
  // What the wave of a tap sets free (`tap`): `lift` things for each tap, and room for two taps at once.
  flurry: { code: 23, way: "petal", shape: "petal-small", span: [0.26, 0.4], speed: 0, life: 0, tint: [1.0, 0.48, 0.66], calm: 0 },
  burst: { code: 24, way: "petal", shape: "leaf", span: [0.12, 0.26], speed: 0, life: 0, tint: [0.42, 0.25, 0.09], calm: 0 },
  ring: { code: 25, way: "smoke", shape: "ribbon", span: [2.4, 4.4], speed: 1, life: 0, tint: [0.62, 0.5, 0.36], calm: 0 },
  // And what else a tap calls for (scene/sent.ts).
  spray: { code: 26, way: "glow", shape: "quad", span: [0.03, 0.075], speed: 15, life: 2.6, tint: [17, 6.6, 1.3], calm: 0 },
  sent: { code: 27, way: "lantern", shape: "lantern", span: [1.6, 1.9], speed: 0, life: 0, tint: [1.35, 0.52, 0.105], calm: 0 },
  gusts: { code: 17, way: "smoke", shape: "ribbon", span: [1.5, 3.2], speed: 1, life: 0, tint: [0.85, 0.74, 0.58], calm: 0 },
};
/** What a falling, drifting or lying thing is, where the entry says so with `as`. Leaves and paper are half as large again as real ones too. */
export const LOOKS: Record<LifeLook, { code: number; shape: Shape; small: Shape; span: [number, number]; tint: Vec3; speed: number }> = {
  petal: { code: 0, shape: "petal", small: "petal-small", span: [0.03, 0.045], tint: [0.9, 0.62, 0.75], speed: 0.95 },
  ginkgo: { code: 1, shape: "ginkgo", small: "ginkgo-small", span: [0.085, 0.125], tint: [0.95, 0.6, 0.07], speed: 0.85 },
  bamboo: { code: 2, shape: "blade", small: "blade", span: [0.14, 0.21], tint: [0.42, 0.47, 0.15], speed: 0.8 },
  leaf: { code: 3, shape: "leaf", small: "leaf", span: [0.055, 0.09], tint: [0.42, 0.25, 0.09], speed: 0.9 },
  grass: { code: 4, shape: "blade", small: "blade", span: [0.1, 0.2], tint: [0.55, 0.46, 0.24], speed: 0.4 },
  paper: { code: 5, shape: "slip", small: "slip", span: [0.26, 0.42], tint: [0.8, 0.74, 0.58], speed: 0.7 },
  ash: { code: 6, shape: "flake", small: "flake", span: [0.02, 0.05], tint: [0.2, 0.19, 0.18], speed: 0.3 },
};
const LYING: LifeKind[] = ["fallen", "floating"];
/** The shape an entry's things have. */
function shapeOf(e: LifeEntry): Shape {
  if (e.as === "hawk" || e.as === "dragonfly") return e.as;
  if (e.as) return LYING.includes(e.kind) ? LOOKS[e.as].small : LOOKS[e.as].shape;
  return KINDS[e.kind].shape;
}
/** An entry's numbers with everything it leaves out filled in. */
export function numbersOf(e: LifeEntry) {
  const k = KINDS[e.kind];
  const look = e.as && e.as !== "hawk" && e.as !== "dragonfly" ? LOOKS[e.as] : null;
  const wings: Partial<Record<string, { span: [number, number]; tint: Vec3 }>> = { hawk: { span: [1.5, 1.7], tint: [0.055, 0.038, 0.026] }, dragonfly: { span: [0.13, 0.16], tint: [0.06, 0.2, 0.26] } };
  const own = look ?? wings[e.as ?? ""];
  return {
    span: e.span ?? own?.span ?? k.span,
    tint: e.tint ?? own?.tint ?? k.tint,
    speed: e.speed ?? (LYING.includes(e.kind) ? 0 : look && e.kind === "petals" ? look.speed : k.speed),
    life: e.life ?? k.life,
    look: look?.code ?? (e.as === "hawk" ? 7 : e.as === "dragonfly" ? 8 : 0),
    carry: e.carry ?? (LYING.includes(e.kind) ? 0 : 1),
  };
}

/** One entry as it is drawn. */
export interface Group {
  entry: LifeEntry;
  way: Way;
  shape: Shape;
  /** Its place in the lists. */
  source: number;
  first: number;
  count: number;
  /** A ball around everything it can reach, or null when it goes with the camera. */
  ball: { center: Vec3; radius: number } | null;
}
export interface LifeTables {
  things: ArrayBuffer;
  sources: Float32Array<ArrayBuffer>;
  groups: Group[];
  count: number;
}

/** Fixed random numbers, 0 to 1. */
export function chance(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const bell = (r: () => number) => (r() + r() + r() - 1.5) / 1.5;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A thing's place, and its first three random numbers (the fourth is its number in the entry). */
type Placed = [...Vec3, number, number, number];

function crown(r: () => number): Placed {
  // Petals let go at the outside of the crown, more of them low.
  const a = r() * Math.PI * 2;
  const d = Math.sqrt(mix(0.12, 1, r()));
  const y = mix(-1, 0.7, r() ** 1.4) * Math.sqrt(1 - 0.75 * d * d);
  // Gusts shake them loose in showers: most start within a few moments of a turn.
  const shower = Math.floor(r() * 5) / 5 + 0.09 * bell(r) + 0.06;
  return [Math.cos(a) * d, y, Math.sin(a) * d, r() < 0.62 ? shower - Math.floor(shower) : r(), r(), r()];
}

function flock(r: () => number, k: number, n: number, line: boolean): Placed {
  if (line) {
    // A ragged wedge behind a leader.
    const rank = Math.ceil(k / 2);
    const side = k % 2 ? 1 : -1;
    return [-rank * 3.6 + bell(r) * 1.4, bell(r) * 1.1, side * rank * 2.7 + bell(r) * 1.3, r(), mix(0.4, 0.9, r()), r()];
  }
  return [bell(r) * (12 + n), bell(r) * (3 + n * 0.22), bell(r) * (9 + n * 0.7), r(), mix(1.2, 3, r()), r()];
}

/** Where a lantern is after `age` seconds, without its sway: as lanternAt in wgsl/life.ts, for the wind of scene/day.ts. */
export function lanternAt(e: LifeEntry, [x, y, z, , pace]: Placed, age: number): Vec3 {
  const { speed, carry } = numbersOf(e);
  const wind = 0.6 * WIND_SPEED * 0.35 * carry * age * mix(0.8, 1.2, pace);
  return [e.at[0] + x * e.size[0] + (0.8 / 0.8544) * wind, y + speed * mix(0.75, 1.3, pace) * age, e.at[2] + z * e.size[2] + (0.3 / 0.8544) * wind];
}
/** Whether a lantern comes before something that has to stay free, or too near the eye, on its way. */
function inTheWay(e: LifeEntry, p: Placed): boolean {
  const life = numbersOf(e).life;
  for (const { eye, free, near } of e.keep ?? [])
    for (let i = 0; i <= 24; i++) {
      const q = lanternAt(e, p, (life * i) / 24);
      const d = q.map((v, k) => v - eye[k]);
      const far = Math.hypot(...d);
      if (far < near) return true;
      const turn = (Math.atan2(d[0], -d[2]) * 180) / Math.PI;
      const height = (Math.asin(d[1] / far) * 180) / Math.PI;
      // Some keep farther off than others, or the free place would have an edge.
      for (const [t, h, wide, high] of free) if (Math.hypot((((turn - t + 540) % 360) - 180) / wide, (height - h) / high) < 1 + 0.7 * p[5]) return true;
    }
  return false;
}

/** All of an entry's things. */
export function placeThings(e: LifeEntry, seed: number): Placed[] {
  const r = chance(seed + 1);
  const out: Placed[] = [];
  const free = (): Placed => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, r(), r(), r()];
  if (e.kind === "drift") {
    // Wisps, not an even spread, which would read as snow. A wisp sinks as one, so it stays together.
    for (let left = e.count; left > 0; ) {
      const wisp = Math.min(left, r() < 0.4 ? 1 : 2 + Math.floor(r() * 7));
      const [x, y, z] = free();
      const sink = r();
      const turn = r() * Math.PI;
      for (let i = 0; i < wisp; i++) {
        const along = bell(r) * 0.3;
        const across = bell(r) * 0.1;
        out.push([x + Math.cos(turn) * along - Math.sin(turn) * across, y + bell(r) * 0.2, z + Math.sin(turn) * along + Math.cos(turn) * across, r(), r(), sink]);
      }
      left -= wisp;
    }
    // Thinned from the end, wisps go one after another.
    return out;
  }
  if (e.kind === "fallen" || e.kind === "floating") {
    const spots = e.spots ?? [[0, 0, Math.max(e.size[0], e.size[2]), 1]];
    const total = spots.reduce((s, p) => s + p[3], 0);
    for (let i = 0; i < e.count; i++) {
      let pick = r() * total;
      const spot = spots.find((s) => (pick -= s[3]) <= 0) ?? spots[spots.length - 1];
      const a = r() * Math.PI * 2;
      const d = spot[2] * r() ** 0.8 * (0.35 + 0.65 * r());
      const clamp = (v: number, m: number) => Math.min(m, Math.max(-m, v));
      out.push([clamp(spot[0] + Math.cos(a) * d, e.size[0]), 0, clamp(spot[1] + Math.sin(a) * d, e.size[2]), r(), r(), r()]);
    }
    return out;
  }
  if (e.kind === "lanterns") {
    // Each rises out of the cloud where it stands, or from `floor`. Those that would come before the moon are left out and others tried.
    for (let i = 0, tries = 0; i < e.count && tries < e.count * 60; tries++) {
      const [x, , z, a, b, c] = free();
      const top = e.floor ?? seaTop(e.at[0] + x * e.size[0], e.at[2] + z * e.size[2]);
      const one: Placed = [x, top + e.at[1], z, a, b, c];
      if (tries < e.count * 50 && inTheWay(e, one)) continue;
      out.push(one);
      i++;
    }
    return out;
  }
  // Where they stand in the world; the last number is their size.
  if (e.kind === "drips") return (e.points ?? []).map(([x, y, z]): Placed => [x - e.at[0], y - e.at[1], z - e.at[2], r(), r(), r()]);
  if (e.kind === "lights") return (e.points ?? []).map(([x, y, z, s]): Placed => [x - e.at[0], y - e.at[1], z - e.at[2], r(), r(), s]);
  const line = (e.span?.[0] ?? 0) >= 1.4;
  for (let i = 0; i < e.count; i++) {
    if (e.kind === "petals") out.push(crown(r));
    else if (e.kind === "birds") out.push(flock(r, i, e.count, line));
    // Cranes: how far behind the first (metres of its way), how much higher, how much wider its oval.
    // Before the moon they keep a quarter of the round apart, so that one is before the disc whenever the other has left it.
    else if (e.kind === "cranes" && e.moon) out.push([i * Math.PI * 0.25 * (e.size[0] + e.size[2]), i % 2 ? -0.5 : 0.3, 1, r(), r(), r()]);
    else if (e.kind === "cranes") out.push([i * 9 + bell(r) * 1.5, (i % 2 ? 2.2 : 0) + bell(r), 1 + (i % 2 ? 0.07 : 0) + bell(r) * 0.02, r(), r(), r()]);
    else if (e.kind === "sparks") {
      // The way it flies off: mostly up, in a few bursts.
      const a = r() * Math.PI * 2;
      const s = Math.sqrt(r()) * 0.75;
      out.push([Math.cos(a) * s, Math.sqrt(1 - s * s), Math.sin(a) * s, Math.floor(r() * 4) / 4 + r() * 0.05, r(), r()]);
    } else out.push(free());
  }
  return out;
}

function ball(e: LifeEntry): Group["ball"] {
  const k = KINDS[e.kind];
  if (k.follows || e.moon || e.kind === "lights" || e.kind === "sent") return null;
  const [x, y, z] = e.size;
  const life = e.life ?? k.life;
  let reach = Math.hypot(x, y, z) + 2;
  if (e.kind === "petals") reach += life * (WIND_SPEED * 0.9 * (e.carry ?? 1) + 0.6) + (e.lift ?? 0);
  if (e.kind === "birds") reach += 60;
  if (e.kind === "cranes") reach += 12;
  if (e.kind === "embers") reach += life * Math.max(2.2, (e.speed ?? k.speed) * 1.5);
  if (e.kind === "swallows" || e.kind === "gusts") reach += 9;
  // It is told where the cloud's top is by its things, so this ball stands on it.
  if (e.kind === "lanterns") {
    const { speed } = numbersOf(e);
    const up = life * speed * 1.3;
    const top = e.floor ?? seaTop(e.at[0], e.at[2]);
    return { center: [e.at[0], top + e.at[1] + up / 2, e.at[2]], radius: Math.hypot(x, z) + up + 60 };
  }
  if (e.kind === "sparks" || e.kind === "spray") reach += life * (e.speed ?? k.speed);
  if (e.kind === "smoke") reach += y * 0.8;
  return { center: e.at, radius: reach };
}

export function buildTables(table: readonly LifeEntry[]): LifeTables {
  if (table.length > MAX_SOURCES) throw new Error(`life: ${table.length} entries, room for ${MAX_SOURCES}`);
  const total = table.reduce((s, e) => s + e.count, 0);
  const things = new ArrayBuffer(Math.max(1, total) * THING_BYTES);
  const f = new Float32Array(things);
  const u = new Uint32Array(things);
  const sources = new Float32Array((Math.max(1, table.length) * SOURCE_BYTES) / 4);
  const groups: Group[] = [];
  let first = 0;
  // Things of one kind lie next to each other, so that entries shown whole can be drawn together.
  const order = table.map((entry, seed) => ({ entry, seed })).sort((a, b) => KINDS[a.entry.kind].code - KINDS[b.entry.kind].code || shapeOf(a.entry).localeCompare(shapeOf(b.entry)) || a.seed - b.seed);
  order.forEach(({ entry: e, seed }, source) => {
    const k = KINDS[e.kind];
    const { span, speed, life, tint, look, carry } = numbersOf(e);
    sources.set(
      [
        ...e.at, k.code,
        ...e.size, e.tap ? answerCode(e.tap) : (e.start ?? chance(seed + 77)()),
        ...span, e.lift ?? 0, e.floor ?? -1e4,
        speed, life, ((e.heading ?? 0) * Math.PI) / 180, seed,
        ...tint, 0,
        look, carry, e.moon ?? 0, 0,
      ],
      (source * SOURCE_BYTES) / 4,
    );
    const placed = placeThings(e, seed);
    placed.forEach(([x, y, z, a, b, c], i) => {
      const o = ((first + i) * THING_BYTES) / 4;
      f.set([x, y, z], o);
      u[o + 3] = source;
      f.set([a, b, c, i], o + 4);
    });
    groups.push({ entry: e, way: k.way, shape: shapeOf(e), source, first, count: placed.length, ball: ball(e) });
    first += placed.length;
  });
  return { things, sources, groups, count: first };
}

/** How much of an entry is there at a frame, 0 to 1: soft at both ends of its range. */
export function fadeAt(e: LifeEntry, frame: number): number {
  const [a, b] = e.frames;
  const fade = e.fade ?? 10;
  const t = Math.min(1, Math.max(0, Math.min(frame - a, b - frame) / Math.max(fade, 1e-6)));
  return t * t * (3 - 2 * t);
}

/** The share of its things an entry shows at a frame, 0 to 1 (its `by` pairs, straight lines between them). */
export function densityAt(e: LifeEntry, frame: number): number {
  const by = e.by;
  if (!by?.length) return 1;
  if (frame <= by[0][0]) return by[0][1];
  for (let i = 1; i < by.length; i++) {
    const [f1, s1] = by[i];
    if (frame > f1) continue;
    const [f0, s0] = by[i - 1];
    return s0 + ((s1 - s0) * (frame - f0)) / Math.max(f1 - f0, 1e-6);
  }
  return by[by.length - 1][1];
}

/**
 * How many of an entry's things show, as a number with a fraction: the last one is only partly there, so none pops in.
 * `share` is the tier's part, `taps` how many taps of the entry's own kind are not over yet. With reduced motion (`calm`) only what lies still is left, and a few motes.
 */
export function shownAt(g: Pick<Group, "entry" | "count">, frame: number, share: number, calm: boolean, taps = 0): number {
  const e = g.entry;
  const k = KINDS[e.kind];
  if (calm && k.calm === 0) return 0;
  // Nobody has tapped: not one of them is drawn. Where each tap has things of its own (`lift`), none of them is left out.
  if (e.tap) return e.lift ? Math.min(g.count, taps * e.lift) : taps && g.count * share;
  // One of three cranes is no pair: small numbers are not thinned below two.
  // What rings the water is never thinned: the water would ring where nothing fell.
  const whole = e.kind === "lights" || e.kind === "falls" || e.kind === "riser" || e.kind === "dips" || e.kind === "drips" || e.kind === "sent";
  const full = Math.max(Math.min(g.count, e.kind === "cranes" || e.kind === "smoke" || e.kind === "butterflies" ? 2 : 1), g.count * (whole ? 1 : share));
  return full * densityAt(e, frame) * (calm ? k.calm : 1);
}
