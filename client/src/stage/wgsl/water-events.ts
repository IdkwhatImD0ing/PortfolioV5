import type { Vec3 } from "../gpu/math";
import { BLOSSOM, COURT, FALL, POND, stopOf, stopPoint } from "../scene/layout";

/**
 * Whatever touches water: petals, koi coming up, a dragonfly's tail, drops from the eaves, the visitor's finger.
 * Where and when is a plain function of an event's number, through an integer hash, so that the petal (wgsl/life.ts,
 * in the vertex shader) and its ring (wgsl/surface.ts, in the fragment shader) agree without telling each other.
 * The TypeScript twin of those sums is here too, for the tests and for the page's pointer.
 */

export interface Pond {
  /** Middle of the water, at its level. */
  center: Vec3;
  /** Half axes of the water that is surely there (inside the sheets of scripts/stage/water.mjs), metres. */
  half: [x: number, z: number];
  /** Where its petals let go: a crown, and half its size. None: they blow in from upwind. */
  from: { at: Vec3; spread: Vec3 } | null;
}
export const PONDS: Pond[] = [
  { center: [POND.center[0], POND.center[1], POND.center[2]], half: [21.5, 20], from: { at: [BLOSSOM[0], 76, BLOSSOM[2]], spread: [5, 1.6, 5] } },
  // The lotus pool before the library (library_site.py) and the koi pool under the abode's fall (abode/garden.py).
  { center: stopPoint(stopOf("library"), -21, -15, -0.35), half: [7.4, 7.4], from: null },
  { center: stopPoint(stopOf("abode"), 14.4, 18.4, FALL.pool[1] - stopOf("abode").at[1]), half: [9.6, 9.6], from: null },
];

export const PETAL = 0;
/** One that falls large and close to the middle of the picture at the hold. */
export const HERO = 1;
export const KOI_UP = 2;
export const DIP = 3;

export interface Stream {
  pond: number;
  kind: number;
  /** Seconds between two events, on average. */
  period: number;
  /** Share of a period this stream runs behind the clock, so that streams do not beat together. */
  phase: number;
  /** The oval of the water it happens in: middle and half axes. */
  x: number;
  z: number;
  rx: number;
  rz: number;
}
const at = (pond: number, kind: number, period: number, phase: number, dx: number, dz: number, rx: number, rz: number): Stream => ({
  pond, kind, period, phase, x: PONDS[pond].center[0] + dx, z: PONDS[pond].center[2] + dz, rx, rz,
});
export const STREAMS: Stream[] = [
  // The terrace pond. At the hold (frame 217) the picture holds it from 3 to 15 metres north of its middle.
  at(0, PETAL, 2.3, 0.13, 7.5, -8, 11, 6.5),
  at(0, PETAL, 4.9, 0.61, 9, 4, 7, 6),
  at(0, HERO, 12, 0.35, 6.5, -8, 3.5, 2.5),
  at(0, KOI_UP, 9.5, 0.8, 9, -7, 6, 4),
  at(0, DIP, 13, 0.45, 8, -5, 6, 5),
  // The lotus pool and the koi pool: the same, more sparsely.
  at(1, PETAL, 4.2, 0.27, 2.4, -1.6, 3.6, 3.4),
  at(1, DIP, 15, 0.7, 2, -1.5, 3, 3),
  at(2, PETAL, 3.6, 0.52, -1, 1, 6.5, 6),
  at(2, KOI_UP, 11, 0.2, 0, 1.5, 5.5, 5),
];
/** Which streams are of a kind, by their place in STREAMS. */
export const streamsOf = (kind: number) => STREAMS.flatMap((s, i) => (s.kind === kind ? [i] : []));

/** Seconds a petal is in the air before it touches, at most; and lies on the water after, at most. */
export const FALL_S = 12;
export const AFLOAT_S = 46;
/** How many petals of a stream there can be at once: that many things of the life pass share its events between them. */
export const slotsOf = (s: Stream) => Math.ceil((FALL_S + AFLOAT_S) / s.period) + 2;
/** Seconds and metres between the dips of one pass of a dragonfly. */
export const DIP_S = 0.55;
export const DIP_M = 0.75;

/** Drops from the eaves of the two gates, where the night's rain still stands on the flags: x, height of the eave, z. */
export const DRIPS: Vec3[] = [
  [-6.0, 60.9, 15.2], [-5.0, 60.9, 15.2], [-4.1, 60.9, 14.9], [5.6, 60.9, 15.8], [-0.4, 60.9, 8.8], [3.8, 60.9, 8.7], [4.6, 60.9, 8.9], [-1.7, 46.9, -36.1],
];
export const GROUND = COURT.y;

/** A 32-bit mix (pcg). */
export function mix32(v: number): number {
  const s = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0;
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
}
/** The k-th random number (0 to 1) of event n of stream s: the same on the card. */
export const chance = (s: number, n: number, k: number) => (mix32((mix32(s * 16 + k) + n) >>> 0) >>> 8) / 16777216;

export interface WaterEvent {
  x: number;
  z: number;
  /** The second at which it touches the water. */
  t: number;
}
function plain(i: number, n: number): WaterEvent {
  const s = STREAMS[i];
  const a = chance(i, n, 1) * Math.PI * 2;
  const d = Math.sqrt(chance(i, n, 2));
  return { x: s.x + Math.cos(a) * s.rx * d, z: s.z + Math.sin(a) * s.rz * d, t: (n + s.phase + 0.6 * chance(i, n, 0)) * s.period };
}
export function eventAt(i: number, n: number): WaterEvent {
  // Now and then a gust shakes two or three loose together: one comes down right after the one before it, close by.
  if (STREAMS[i].kind === PETAL && chance(i, n, 3) < 0.2) {
    const b = plain(i, n - 1);
    return { x: b.x + (chance(i, n, 5) - 0.5) * 2.4, z: b.z + (chance(i, n, 6) - 0.5) * 2.4, t: b.t + 0.3 + 0.8 * chance(i, n, 4) };
  }
  return plain(i, n);
}

/**
 * What the shaken blossom tree sheds (a tap: BLOSSOM in scene/answers.ts). Petal n lets go so many seconds after the tap, and comes
 * down so many seconds after it, one part of them on the water, the rest on the ground about the tree. As wFlurry on the card.
 */
export const FLURRY = 380;
const FLURRY_WET = 0.3;
/** Half axes of the water they come down on, and its middle from the pond's: before the mirror, as seen from the hold. */
const WET = { x: 8, z: -5, rx: 11, rz: 10 };
const DRY = { x: BLOSSOM[0] + 2.5, z: BLOSSOM[2] + 4, rx: 10, rz: 8 };
export const FLURRY_GROUND = 70.4;
/** Seconds such a petal lies on the water. */
export const FLURRY_FLOATS_S = 6;
/** Which numbers a petal draws: its place in the flurry and the second of the tap, as the card knows it. */
export const flurrySeed = (i: number, second: number) => i + 1000 * (Math.floor(Math.fround(second) * 8) % 65536);
export function flurryAt(n: number): WaterEvent & { leaves: number; wet: boolean } {
  const wet = chance(40, n, 1) < FLURRY_WET;
  const leaves = 0.06 + 1.5 * chance(40, n, 0) ** 2;
  const a = chance(40, n, 3) * Math.PI * 2;
  const d = Math.sqrt(chance(40, n, 4));
  const c = PONDS[0].center;
  const on = wet ? { ...WET, x: c[0] + WET.x, z: c[2] + WET.z } : DRY;
  return { x: on.x + Math.cos(a) * on.rx * d, z: on.z + Math.sin(a) * on.rz * d, t: leaves + (wet ? 3.4 : 2.4) + (wet ? 3.4 : 2.4) * chance(40, n, 2), leaves, wet };
}

/** Seconds a ring of each kind of event lasts. */
export const RING_S = [6, 8, 8.5, 3.2];
/** How many rings the water's shader takes at most; and how far off a pond still rings, metres. */
export const RINGS = 128;
export const RINGS_REACH = 150;

/**
 * The rings on the water at second t, for the ponds near the eye: into `out`, four numbers each (x, z, seconds since
 * the touch, the kind of event), youngest kept when there are too many. Returns how many. The page works this out once
 * a frame from the same hash as the petals' paths, so that no pixel has to. `shaken`: when the blossom tree was tapped.
 */
export function ringsAt(t: number, eye: Vec3, out: Float32Array, shaken: readonly number[] = []): number {
  const found: [number, number, number, number][] = [];
  for (const second of shaken)
    for (let i = 0; i < FLURRY; i++) {
      const e = flurryAt(flurrySeed(i, second));
      const age = t - second - e.t;
      if (e.wet && age > 0 && age < RING_S[PETAL]) found.push([e.x, e.z, age, PETAL]);
    }
  STREAMS.forEach((s, i) => {
    const c = PONDS[s.pond].center;
    if (Math.hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]) > RINGS_REACH) return;
    const life = RING_S[s.kind];
    // As far ahead as a petal shaken loose with the one before it can run early.
    const last = Math.floor(t / s.period - s.phase) + 1;
    for (let n = last; n >= last - Math.ceil((life + 1) / s.period) - 2; n--) {
      const e = eventAt(i, n);
      const dips = s.kind === DIP ? 3 : 1;
      const way = chance(i, n, 7) * Math.PI * 2;
      for (let j = 0; j < dips; j++) {
        const age = t - e.t - j * DIP_S;
        if (age <= 0 || age >= life) continue;
        found.push([e.x + Math.cos(way) * DIP_M * j, e.z + Math.sin(way) * DIP_M * j, age, s.kind]);
      }
    }
  });
  found.sort((a, b) => a[2] - b[2]);
  const count = Math.min(found.length, RINGS);
  out.fill(0);
  for (let i = 0; i < count; i++) out.set(found[i], i * 4);
  return count;
}

/** When drip i last landed (or will, within `ahead` seconds): as wDrip on the card. */
export function dripLanded(i: number, t: number, ahead = 0): number {
  const period = 2.1 + 3.4 * chance(31, i, 0);
  const phase = chance(31, i, 1) * period;
  return Math.floor((t + ahead - phase) / period) * period + phase;
}

/**
 * The water a ray from the camera meets, if any: the pond and the place. Nothing about what stands before it: the
 * caller asks the collision copy for that.
 */
export function waterUnder(origin: Vec3, dir: Vec3, reach = 140): { pond: number; point: Vec3; distance: number } | null {
  let best: { pond: number; point: Vec3; distance: number } | null = null;
  if (dir[1] > -1e-3) return null;
  for (let pond = 0; pond < PONDS.length; pond++) {
    const p = PONDS[pond];
    const distance = (p.center[1] - origin[1]) / dir[1];
    if (distance <= 0 || distance > reach || (best && distance > best.distance)) continue;
    const x = origin[0] + dir[0] * distance;
    const z = origin[2] + dir[2] * distance;
    if (((x - p.center[0]) / p.half[0]) ** 2 + ((z - p.center[2]) / p.half[1]) ** 2 > 1) continue;
    best = { pond, point: [x, p.center[1], z], distance };
  }
  return best;
}

/** How many touches of a moving finger are remembered. */
export const STIRS = 16;
/** Seconds a small ring of a finger lives. */
export const STIR_S = 2.6;

const f = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const vec3 = (v: Vec3) => `vec3f(${v.map(f).join(", ")})`;

/** The events, for both shaders. No bindings, nothing needed before it. */
export const WATER_EVENTS = /* wgsl */ `
struct WStream { pond: u32, kind: u32, period: f32, phase: f32, at: vec2f, half: vec2f }
const W_STREAMS = array<WStream, ${STREAMS.length}>(${STREAMS.map((s) => `WStream(${s.pond}u, ${s.kind}u, ${f(s.period)}, ${f(s.phase)}, vec2f(${f(s.x)}, ${f(s.z)}), vec2f(${f(s.rx)}, ${f(s.rz)}))`).join(", ")});
const W_PONDS = array<vec3f, ${PONDS.length}>(${PONDS.map((p) => vec3(p.center)).join(", ")});
const W_HALF = array<vec2f, ${PONDS.length}>(${PONDS.map((p) => `vec2f(${p.half.map(f).join(", ")})`).join(", ")});
const W_DIP_S = ${f(DIP_S)}; const W_DIP_M = ${f(DIP_M)};
const W_DRIPS = array<vec3f, ${DRIPS.length}>(${DRIPS.map(vec3).join(", ")});
fn wMix(v: u32) -> u32 {
  let s = v * 747796405u + 2891336453u;
  let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
fn wChance(s: u32, n: i32, k: u32) -> f32 { return f32(wMix(wMix(s * 16u + k) + bitcast<u32>(n)) >> 8u) / 16777216.0; }
/** where (x, z) and the second at which it touches */
struct WEvent { at: vec2f, t: f32 }
fn wPlain(i: u32, n: i32) -> WEvent {
  let s = W_STREAMS[i];
  let a = wChance(i, n, 1u) * 6.283185307179586; let d = sqrt(wChance(i, n, 2u));
  return WEvent(s.at + vec2f(cos(a), sin(a)) * s.half * d, (f32(n) + s.phase + 0.6 * wChance(i, n, 0u)) * s.period);
}
fn wEvent(i: u32, n: i32) -> WEvent {
  if (W_STREAMS[i].kind == ${PETAL}u && wChance(i, n, 3u) < 0.2) {
    let b = wPlain(i, n - 1);
    return WEvent(b.at + (vec2f(wChance(i, n, 5u), wChance(i, n, 6u)) - 0.5) * 2.4, b.t + 0.3 + 0.8 * wChance(i, n, 4u));
  }
  return wPlain(i, n);
}
const W_FLURRY_WET = ${f(FLURRY_WET)};
/** Petal n of a shaken tree, as flurryAt: a throw, whether it comes down on the water (below W_FLURRY_WET), and how many seconds after the tap it touches and lets go. */
fn wFlurry(n: i32) -> vec4f {
  let wet = wChance(40u, n, 1u); let leaves = 0.06 + 1.5 * wChance(40u, n, 0u) * wChance(40u, n, 0u);
  return vec4f(wChance(40u, n, 5u), wet, leaves + select(2.4, 3.4, wet < W_FLURRY_WET) + select(2.4, 3.4, wet < W_FLURRY_WET) * wChance(40u, n, 2u), leaves);
}
/** Where it does. */
fn wFlurryAt(n: i32) -> vec2f {
  let a = wChance(40u, n, 3u) * 6.283185307179586; let d = sqrt(wChance(40u, n, 4u)); let way = vec2f(cos(a), sin(a)) * d;
  if (wChance(40u, n, 1u) < W_FLURRY_WET) { return W_PONDS[0].xz + vec2f(${f(WET.x)}, ${f(WET.z)}) + way * vec2f(${f(WET.rx)}, ${f(WET.rz)}); }
  return vec2f(${f(DRY.x)}, ${f(DRY.z)}) + way * vec2f(${f(DRY.rx)}, ${f(DRY.rz)});
}
/** The way of a dragonfly's line of dips. */
fn wDipWay(i: u32, n: i32) -> vec2f { let a = wChance(i, n, 7u) * 6.283185307179586; return vec2f(cos(a), sin(a)); }
/** Drip i: seconds since it last landed (negative, down to -ahead: the next one is in the air). */
fn wDrip(i: u32, t: f32, ahead: f32) -> f32 {
  let period = 2.1 + 3.4 * wChance(31u, i32(i), 0u);
  let phase = wChance(31u, i32(i), 1u) * period;
  return t - (floor((t + ahead - phase) / period) * period + phase);
}
`;
