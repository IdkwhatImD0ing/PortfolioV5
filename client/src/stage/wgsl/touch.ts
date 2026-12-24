import type { Vec3 } from "../gpu/math";
import { ANSWERS, type AnswerName, answerCode } from "../scene/answers";

/**
 * The touch table: where the visitor's pointer has just been, and what was tapped. Every shader that lets something give way or
 * answer reads the same few rows, from Env (`env`), Air (`air`) or the cloth's own uniform.
 *
 * The pointer is a hand that sweeps over the picture, so a row of its breath is a stretch of its way as the eye saw it: all
 * that lay under it gives way, near or far, and nobody has to know what that was.
 *
 *   breathEye   where the eye was; the second the stretch ended
 *   breathAxis  from the eye to the middle of the stretch; half the hand's width, as a share of the distance
 *   breathFrom  where it began, on a picture one metre before the eye, from that middle; its second
 *   breathTo    where it ended, likewise; how fast it went there, metres a second for each metre of distance
 *   handMap     the same laid out as a map of the picture (wgsl/breath.ts): from the world to that map now, and a picture ago
 *   handRight, handUp  which way across and up on it are in the world
 *   taps        the last taps: where, and when. One that has to wait for its blow (Answer.wait) lies in the future until then:
 *               whoever reads them lets a tap of less than no age alone, but for what draws back before the blow
 *   tapKind     what each was (scene/answers.ts; 0: none)
 *   touched     how many rows of breath and of taps there are; 1 while the sea of cloud is dented, and how high it lies there
 *               (wgsl/air/dents.ts). All 0: nothing to work out, and nothing may be.
 */
export const BREATHS = 16;
export const TAPS = 4;
/** Seconds until what a breath has moved is still again. */
export const BREATH_S = 2.4;
/** Fastest a pointer may blow, metres a second: a banner swells, it does not tear. */
export const BREATH_FASTEST = 9;
/** Half the width of the hand, as a share of the distance: about a twelfth of the picture's height. */
export const HAND = 0.05;
/** Near by it is never narrower than this, metres. */
const HAND_M = 0.3;
export const TOUCH_FIELDS = {
  breathEye: `array<vec4f,${BREATHS}>`,
  breathAxis: `array<vec4f,${BREATHS}>`,
  breathFrom: `array<vec4f,${BREATHS}>`,
  breathTo: `array<vec4f,${BREATHS}>`,
  handMap: "mat4x4f",
  handBefore: "mat4x4f",
  handRight: "vec4f",
  handUp: "vec4f",
  taps: `array<vec4f,${TAPS}>`,
  tapKind: "vec4f",
  touched: "vec4f",
} as const;

const f = (v: number) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
export const TAP_CODES = /* wgsl */ ANSWERS.map((a) => `const TAP_${a.name} = ${f(answerCode(a.name))};`).join("\n");

/** Needs a uniform called `of` with TOUCH_FIELDS in it. */
export const touchWgsl = (of: string) => /* wgsl */ `
${TAP_CODES}
/** Of the wind each kind of tap sets free: speed of its front, how hard it blows, how far it reaches. */
const TAP_WAVE = array<vec3f, ${ANSWERS.length + 1}>(vec3f(0.0), ${ANSWERS.map((a) => `vec3f(${[a.wave?.speed ?? 0, a.wave?.hard ?? 0, a.wave?.reach ?? 1].map(f).join(", ")})`).join(", ")});
/** Seconds since the last tap of a kind, and where it was; 1e6 where there was none. */
fn tapOf(kind: f32, t: f32) -> vec4f {
  var found = vec4f(0.0, 0.0, 0.0, 1e6);
  for (var i = 0; i < i32(${of}.touched.y); i++) {
    let age = t - ${of}.taps[i].w;
    if (${of}.tapKind[i] == kind && age >= 0.0 && age < found.w) { found = vec4f(${of}.taps[i].xyz, age); }
  }
  return found;
}
fn touchCount() -> i32 { return i32(${of}.touched.x + ${of}.touched.y); }
/**
 * Touch number i, first the pointer's stretches and then the taps: how hard and which way it blew at p when it came by
 * (metres a second), and how many seconds ago that was. Below 0: not yet, or never.
 */
fn touchAt(i: i32, p: vec3f, t: f32) -> vec4f {
  let none = vec4f(0.0, 0.0, 0.0, -1.0);
  let k = i - i32(${of}.touched.x);
  if (k < 0) {
    let eye = ${of}.breathEye[i]; let axis = ${of}.breathAxis[i]; let v = p - eye.xyz; let z = dot(v, axis.xyz);
    if (z < 0.2) { return none; }
    // On the picture: how far along the stretch, and how far off it.
    let begin = ${of}.breathFrom[i]; let end = ${of}.breathTo[i];
    let way = end.xyz - begin.xyz; let long = max(length(way), 1e-5); let dir = way / long;
    let q = v / z - axis.xyz - begin.xyz; let x = dot(q, dir); let off = q - dir * x;
    let r = max(axis.w, ${f(HAND_M)} / z); let e = dot(off, off) / (r * r);
    if (e > 7.0 || x < -1.6 * r || x > long + 1.6 * r) { return none; }
    // One stretch ends as the next begins, so a long way of many pieces is as even as one.
    let share = smoothstep(-1.6, 1.6, x / r) - smoothstep(-1.6, 1.6, (x - long) / r);
    let hard = min(end.w * z, ${f(BREATH_FASTEST)}) * exp(-e) * share;
    // It takes things along, and parts them a little to both sides.
    return vec4f((dir + 0.5 * off / r) * hard, t - mix(begin.w, eye.w, clamp(x / long, 0.0, 1.0)));
  }
  let wave = TAP_WAVE[u32(${of}.tapKind[k])]; let d = p - ${of}.taps[k].xyz; let far = length(d);
  if (wave.y <= 0.0 || far > wave.z) { return none; }
  // A front that runs outwards, weaker the farther it has come.
  return vec4f((d / max(far, 0.5) + vec3f(0.0, 0.3, 0.0)) * wave.y * (1.0 - far / wave.z), t - ${of}.taps[k].w - far / wave.x);
}
/** How far off p stretch i of the pointer's way went by (metres, as the eye saw it), and how many seconds ago. For what lights up under a stroke. */
fn strokeAt(p: vec3f, i: i32, t: f32) -> vec2f {
  let eye = ${of}.breathEye[i]; let axis = ${of}.breathAxis[i]; let v = p - eye.xyz; let z = dot(v, axis.xyz);
  if (z < 0.2) { return vec2f(1e3, -1.0); }
  let begin = ${of}.breathFrom[i]; let way = ${of}.breathTo[i].xyz - begin.xyz;
  let q = v / z - axis.xyz - begin.xyz; let k = clamp(dot(q, way) / max(dot(way, way), 1e-10), 0.0, 1.0);
  return vec2f(length(q - way * k) * z, t - mix(begin.w, eye.w, k));
}
/** The same for an upright thing at p.xz that reaches from \`foot\` up to \`top\`: it matters that the hand crosses it, not at what height. */
fn strokeOver(p: vec3f, foot: f32, top: f32, i: i32, t: f32) -> vec2f {
  let eye = ${of}.breathEye[i]; let axis = ${of}.breathAxis[i].xyz; let begin = ${of}.breathFrom[i];
  let a = axis + begin.xyz; let b = axis + ${of}.breathTo[i].xyz; let h = p.xz - eye.xz;
  let ca = a.x * h.y - a.z * h.x; let cb = b.x * h.y - b.z * h.x;
  // Metres beside it at both ends, near enough: most stretches go by far off, and there are many.
  if (ca * cb > 0.0 && min(abs(ca), abs(cb)) > 3.5) { return vec2f(1e3, -1.0); }
  let k = clamp(ca / select(ca - cb, 1e-6, abs(ca - cb) < 1e-6), 0.0, 1.0);
  let d = mix(a, b, k); let flat0 = max(length(d.xz), 1e-4);
  if (dot(d.xz, h) <= 0.0) { return vec2f(1e3, -1.0); }
  let y = eye.y + d.y / flat0 * length(h);
  return vec2f(length(vec2f(mix(ca, cb, k) / flat0, max(max(foot - y, y - top), 0.0))), t - mix(begin.w, eye.w, k));
}
/** All of it is over by BREATH_S. */
fn touchEnds(age: f32) -> f32 { return 1.0 - smoothstep(${f(BREATH_S * 0.6)}, ${f(BREATH_S)}, age); }
/** Wind at a place (metres a second) that the visitor has made: the pointer going by, and the waves of what was tapped. */
fn touchWind(p: vec3f, t: f32) -> vec3f { return touchWindBut(p, t, 0.0); }
/** The same without the waves of one kind of tap, for what answers that kind in a way of its own. */
fn touchWindBut(p: vec3f, t: f32, kind: f32) -> vec3f {
  var wind = vec3f(0.0); let rows = i32(${of}.touched.x);
  for (var i = 0; i < touchCount(); i++) {
    if (kind > 0.0 && i >= rows && ${of}.tapKind[max(i - rows, 0)] == kind) { continue; }
    let v = touchAt(i, p, t);
    if (v.w > 0.0) { wind += v.xyz * smoothstep(0.0, 0.10, v.w) * exp(-v.w / 0.36) * touchEnds(v.w); }
  }
  return wind;
}
/** What is rooted is bent over by it, swings back beyond its rest, and is still after a swing or two: radians a second, and how much of the swing is left. */
const SWING_BEAT = 5.4;
fn swingLeft(age: f32) -> f32 { return smoothstep(0.0, 0.16, age) * exp(-1.62 * age) * touchEnds(age); }
/** What floats is carried off its own way, metres for each metre a second, and comes back to it slowly. */
fn driftOf(age: f32) -> f32 { return 0.17 * (1.0 - exp(-5.0 * age)) * (1.0 - smoothstep(0.35, ${f(BREATH_S)}, age)); }
/** Both for the waves of taps alone: the pointer's part is looked up on the map. */
fn waveSwing(p: vec3f, t: f32, late: f32) -> vec3f {
  var bent = vec3f(0.0);
  for (var i = i32(${of}.touched.x); i < touchCount(); i++) {
    let v = touchAt(i, p, t);
    if (v.w > 0.0) { bent += v.xyz * swingLeft(v.w) * sin(SWING_BEAT * v.w + late); }
  }
  return bent;
}
fn waveDrift(p: vec3f, t: f32) -> vec3f {
  var off = vec3f(0.0);
  for (var i = i32(${of}.touched.x); i < touchCount(); i++) {
    let v = touchAt(i, p, t);
    if (v.w > 0.0) { off += v.xyz * driftOf(v.w); }
  }
  return off;
}
`;

type Row = [number, number, number, number];
/** A map on which nothing lies. */
export const NOWHERE: number[] = Array(16).fill(0);
export interface Stretch {
  from: readonly number[];
  to: readonly number[];
  since: number;
  second: number;
  /** Where the eye was when it began. */
  eye: Vec3;
}
/** Longer than this without a movement (seconds), and the pointer has rested: it starts anew. */
const REST_S = 0.3;
const away = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
/** How far p lies from the straight way from a to b. */
function offWay(p: readonly number[], a: readonly number[], b: readonly number[]): number {
  const way = b.map((v, i) => v - a[i]);
  const long = way.reduce((s, v) => s + v * v, 0);
  const k = long > 0 ? Math.max(0, Math.min(1, way.reduce((s, v, i) => s + v * (p[i] - a[i]), 0) / long)) : 0;
  return away(p, a.map((v, i) => v + way[i] * k));
}

/**
 * The way of a pointer as a short list of straight stretches that hang together. The newest grows with the pointer, so that
 * what it touches answers at once. A stretch is only let go when all it did is over, and never bent once it lies: nothing jumps.
 */
export class Stroke {
  rows: Stretch[] = [];
  private last: { at: readonly number[]; second: number } | null = null;
  constructor(
    private readonly room: number,
    /** Seconds until all a stretch did is over. */
    private readonly lasts: number,
  ) {}

  /** `slack`: this much off the way nobody sees; `leap`: this far at once is no movement, the pointer was set down elsewhere. */
  add(at: readonly number[], second: number, eye: Vec3, slack: number, leap: number) {
    const from = this.last;
    if (!from || second - from.second > REST_S || second <= from.second || away(at, from.at) > leap) {
      this.last = { at, second };
      return;
    }
    if (away(at, from.at) < slack * 0.3) return;
    this.settle(second);
    const row = this.rows[this.rows.length - 1];
    const full = this.rows.length >= this.room;
    const straight = row?.to === from.at && offWay(row.to, row.from, at) < slack;
    // As many in a second as there is room for, with a few left for corners.
    if (straight && (full || second - row.since < (1.25 * this.lasts) / this.room)) Object.assign(row, { to: at, second });
    else if (full) return;
    else this.rows.push({ from: from.at, to: at, since: from.second, second, eye });
    this.last = { at, second };
  }
  /** Lets go what is over. */
  settle(second: number): Stretch[] {
    this.rows = this.rows.filter((r) => second - r.second < this.lasts);
    return this.rows;
  }
}

/** A tap as what moves on the page's side sees it. */
export interface Tapped {
  /** Seconds since it began to count: below 0 while something still draws back for the blow (Answer.wait). */
  age: number;
  at: Vec3;
  /** Which tap of the visit it was: what flies up at a tap takes turns by it, so a second one does not cut off the first. */
  turn: number;
}
/** What the visitor's hand has just done, at one moment of the clock: taps, and the stretches of the pointer's way, the newest still growing. */
export interface Hands {
  seconds: number;
  taps(name: AnswerName): Tapped[];
  strokes: readonly Stretch[];
}

/** The page's side of the table. */
export class Touches {
  private path = new Stroke(BREATHS, BREATH_S);
  private tapped: { at: Vec3; second: number; kind: number; turn: number }[] = [];
  private turns = 0;

  /** The pointer looks along this ray (`dir`: a unit vector). */
  breathe(eye: Vec3, dir: Vec3, second: number) {
    this.path.add(dir, second, eye, HAND * 0.4, 0.8);
  }

  tap(name: AnswerName, at: Vec3, second: number) {
    const kind = answerCode(name);
    const { from, wait } = ANSWERS[kind - 1];
    this.tapped.push({ at: from ?? at, second: second + (wait ?? 0), kind, turn: this.turns++ });
    if (this.tapped.length > TAPS) this.tapped.shift();
  }

  /** The rows for a uniform with TOUCH_FIELDS. `still`: reduced motion, nothing answers. */
  rows(second: number, still = false) {
    const path = still ? [] : this.path.settle(second).map(seen);
    this.tapped = this.tapped.filter((b) => second - b.second < ANSWERS[b.kind - 1].lasts);
    const taps = still ? [] : this.tapped;
    const fill = (n: number, of: (i: number) => Row | null) => Array.from({ length: n }, (_, i) => of(i) ?? [0, 0, 0, 0]).flat();
    return {
      breathEye: fill(BREATHS, (i) => path[i]?.eye ?? null),
      breathAxis: fill(BREATHS, (i) => path[i]?.axis ?? null),
      breathFrom: fill(BREATHS, (i) => path[i]?.from ?? null),
      breathTo: fill(BREATHS, (i) => path[i]?.to ?? null),
      // The stage knows the lens and fills these in.
      handMap: NOWHERE,
      handBefore: NOWHERE,
      handRight: [1, 0, 0, 0],
      handUp: [0, 1, 0, 0],
      taps: fill(TAPS, (i) => (taps[i] ? [...taps[i].at, taps[i].second] : null)),
      tapKind: Array.from({ length: TAPS }, (_, i) => taps[i]?.kind ?? 0),
      touched: [path.length, taps.length, 0, 0],
    };
  }
  /** The same for what the page moves itself (scene/kicks.ts), or null when there is nothing that could move it. */
  hands(second: number): Hands | null {
    const strokes = this.path.rows.filter((r) => second - r.second < BREATH_S);
    const tapped = this.tapped.filter((t) => second - t.second < ANSWERS[t.kind - 1].lasts);
    if (!strokes.length && !tapped.length) return null;
    const taps = (name: AnswerName) => {
      const kind = answerCode(name);
      return tapped.filter((t) => t.kind === kind).map((t) => ({ age: second - t.second, at: t.at, turn: t.turn }));
    };
    return { seconds: second, taps, strokes };
  }
  /** All taps of a kind that are not over yet, oldest first. */
  all(name: AnswerName): { at: Vec3; second: number }[] {
    const kind = answerCode(name);
    return this.tapped.filter((x) => x.kind === kind);
  }
  /** Whether a ball feels anything of a touch at this second: what sleeps because it is far wakes for that (cloth). */
  reaches(p: Vec3, radius: number, second: number): boolean {
    for (const { at, second: then, kind } of this.tapped) {
      const wave = ANSWERS[kind - 1].wave;
      const far = away(p, at) - radius;
      if (wave && second >= then && far < wave.reach && (second - then) * wave.speed > far - 2) return true;
    }
    return this.path.rows.some((r) => {
      const v = p.map((x, i) => x - r.eye[i]);
      const z = Math.hypot(...v);
      return offWay(v.map((x) => x / z), r.from, r.to) < HAND * 2.7 + radius / z;
    });
  }
}

/** A stretch as the shaders read it. */
function seen(r: Stretch): { eye: Row; axis: Row; from: Row; to: Row } {
  const sum = r.from.map((v, i) => v + r.to[i]);
  const long = Math.hypot(...sum);
  const axis = sum.map((v) => v / long) as Vec3;
  const on = (d: readonly number[]) => {
    const z = d.reduce((s, v, i) => s + v * axis[i], 0);
    return d.map((v, i) => v / z - axis[i]) as Vec3;
  };
  const [from, to] = [on(r.from), on(r.to)];
  return { eye: [...r.eye, r.second], axis: [...axis, HAND], from: [...from, r.since], to: [...to, away(from, to) / Math.max(r.second - r.since, 1e-3)] };
}
