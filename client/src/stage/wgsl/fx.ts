import { FORMATION_PERIOD, FORMATION_RING, FORMATION_RUN } from "../scene/fx";
import { CALL } from "../scene/kicks";
import { stopOf, stopPoint } from "../scene/layout";
import { SUN_LOOKUP } from "./air/reach";
import { FULLSCREEN, SCREEN_HEAD, SKY_LOOKUP } from "./light";
import { touchWgsl } from "./touch";

/** The most entries of the table that can be there (scene/fx.ts). */
export const MAX_FX = 64;
/** Words one entry takes on the card, and what the uniform holds. */
export const FX_FLOATS = 28;
export const FX_JOB_FLOATS = 12 + MAX_FX * 4;
export const FX_CODES = { fall: 0, flame: 1, column: 2, blast: 3, bank: 4, dome: 5, bow: 6, qi: 7 } as const;

const F = stopOf("formation");
const flat = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));
/** Where the formation's light is at a moment: shared with the cut channels in wgsl/surface.ts. */
export const FORMATION_CLOCK = /* wgsl */ `
const F_MID = vec3f(${F.at.map(flat).join(", ")});
const F_RING = ${flat(FORMATION_RING)};
const F_STEP = ${flat(FORMATION_RUN.step)}; const F_HOME = ${flat(FORMATION_RUN.home)}; const F_PERIOD = ${flat(Number(FORMATION_PERIOD.toFixed(3)))};
const F_STATION = array<vec3f, 8>(${Array.from({ length: 8 }, (_, k) => {
  const a = ((22.5 + 45 * k) * Math.PI) / 180;
  return `vec3f(${stopPoint(F, FORMATION_RING * Math.cos(a), FORMATION_RING * Math.sin(a)).map((v) => flat(Number(v.toFixed(3)))).join(", ")})`;
}).join(", ")});
/** Seconds since the light passed a point of the ring \`turn\` stations from the first (0 to 8), or \`inward\` (0 to 1) of the way home. */
fn sinceRing(t: f32, turn: f32) -> f32 { return fract((t - turn * F_STEP) / F_PERIOD) * F_PERIOD; }
fn sinceHome(t: f32, inward: f32) -> f32 { return fract((t - 8.0 * F_STEP - inward * F_HOME) / F_PERIOD) * F_PERIOD; }
/** Which station a place on the ring lies after, 0 to 8. */
fn ringTurn(p: vec3f) -> f32 {
  let a = F_STATION[0].xz - F_MID.xz; let b = F_STATION[1].xz - F_MID.xz; let q = p.xz - F_MID.xz;
  let way = select(-1.0, 1.0, a.x * b.y - a.y * b.x > 0.0);
  let turn = atan2(way * (a.x * q.y - a.y * q.x), dot(a, q)) / 6.2831853;
  return fract(turn + 1.0) * 8.0;
}
/**
 * The same light when a visitor has called it (TAP_ARRAY). tap: the place that was touched and the seconds since. It starts at
 * the nearest station, runs both ways round, and from where the two meet all of it goes home. Below 0: not there yet.
 */
fn calledRing(tap: vec4f, turn: f32) -> f32 { return tap.w - abs(fract((turn - round(ringTurn(tap.xyz))) / 8.0 + 0.5) - 0.5) * 8.0 * ${flat(CALL.step)}; }
fn calledHome(tap: vec4f, inward: f32) -> f32 { return tap.w - 4.0 * ${flat(CALL.step)} - inward * ${flat(CALL.home)}; }
/** How far its own round is hushed meanwhile, 0 to 1. */
fn hushed(age: f32) -> f32 { return smoothstep(0.0, 0.35, age) * (1.0 - smoothstep(6.0, 8.0, age)); }
`;

export const FX_HEAD = /* wgsl */ `
${SCREEN_HEAD}
${SKY_LOOKUP}
${SUN_LOOKUP}
/** box: middle and kind; half its size and a seed. at: where it comes from. a to d: by kind (passes/fx.ts). */
struct Thing { mid: vec4f, half: vec4f, at: vec4f, a: vec4f, b: vec4f, c: vec4f, d: vec4f }
struct Lamp { pos: vec3f, reach: f32, color: vec3f, size: f32 }
struct Job {
  /** where the wind goes (x, z), its strength, seconds */
  wind: vec4f,
  /** picture pixels per pixel of this pass, lanterns' strength, steps of the tier (1 on high), 60ths of a second since the last frame (0: all stands still) */
  size: vec4f,
  /** the forge's qi wheel's own clock, seconds */
  spare: vec4f,
  /** per entry: how much of it is there */
  live: array<vec4f, ${MAX_FX}>,
}
@group(0) @binding(2) var tDepth: texture_depth_2d;
@group(0) @binding(3) var tShadow: texture_depth_2d_array;
@group(0) @binding(4) var sShadow: sampler_comparison;
@group(0) @binding(5) var tReach: texture_2d<f32>;
@group(0) @binding(6) var tSky: texture_2d<f32>;
@group(0) @binding(7) var sLinear: sampler;
@group(0) @binding(8) var<uniform> job: Job;
@group(0) @binding(9) var<storage, read> things: array<Thing>;
/** The clouds' own noise, tiling: r, g heaped puffs, large and small; b, a drawn-out veils. All around a half. */
@group(0) @binding(10) var tNoise: texture_3d<f32>;
@group(0) @binding(11) var sWrap: sampler;
@group(0) @binding(12) var<storage, read> lamps: array<Lamp>;
@group(0) @binding(13) var tMist: texture_3d<f32>;

/** The entry as it is now: a fire that somebody has stoked stands higher and a little wider (job.live.y, scene/kicks.ts). */
fn thingNow(i: u32) -> Thing {
  var t = things[i]; let up = job.live[i].y;
  if (up <= 0.0 || u32(t.mid.w) != ${FX_CODES.flame}u) { return t; }
  let tall = 1.0 + 0.95 * up; let wide = 1.0 + 0.16 * up;
  t.mid.y = t.at.y + (t.mid.y - t.at.y) * tall;
  t.half = vec4f(t.half.xyz * vec3f(wide, tall, wide), t.half.w);
  t.a = vec4f(t.a.x * wide, t.a.y * tall, t.a.z * (1.0 + 0.35 * up), t.a.w);
  return t;
}
struct Box { @builtin(position) at: vec4f, @location(0) @interpolate(flat) i: u32 }
/** A box as one strip of 14 corners. Its far sides are drawn, so it is there with the lens inside it too. */
@vertex fn box(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Box {
  let b = 1u << vi;
  let corner = vec3f(f32((0x287au & b) != 0u), f32((0x02afu & b) != 0u), f32((0x31e3u & b) != 0u)) * 2.0 - 1.0;
  let t = thingNow(ii);
  return Box(view.viewProj * vec4f(t.mid.xyz + corner * t.half.xyz, 1.0), ii);
}
struct Ray { d: vec3f, near: f32, far: f32, limit: f32 }
/** The way through this pixel, and the part of it inside the box and in front of whatever stands there. */
fn rayTo(px: vec2f, depth: f32, t: Thing) -> Ray {
  let d = rayAt(px);
  var limit = 1e6;
  if (depth > 0.0) { limit = distance(worldAt(px, depth), view.eye.xyz); }
  let inv = 1.0 / select(d, vec3f(1e-6), abs(d) < vec3f(1e-6));
  let a = (t.mid.xyz - t.half.xyz - view.eye.xyz) * inv; let b = (t.mid.xyz + t.half.xyz - view.eye.xyz) * inv;
  let lo = min(a, b); let hi = max(a, b);
  return Ray(d, max(max(max(lo.x, lo.y), lo.z), 0.05), min(min(min(hi.x, hi.y), hi.z), limit), limit);
}
fn noiseAt(p: vec3f, lod: f32) -> vec4f { return textureSampleLevel(tNoise, sWrap, p, lod) - 0.5; }
fn more(x: f32, i: f32) -> f32 { return fract(sin(x * 127.1 + i * 311.7) * 43758.5453); }
fn lobe(c: f32, g: f32) -> f32 { let k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (4.0 * PI * k * sqrt(k)); }
/** What reaches p of the sun: near things by the shadow maps, peaks and cloud by the wide map. */
fn sunAt(p: vec3f) -> f32 {
  if (env.sunLight.g < 1e-5) { return 0.0; }
  let z = distance(p, view.eye.xyz);
  var near = 1.0;
  for (var c = 0u; c < 4u; c++) {
    if (z * 1.12 > env.shadowInfo[c].w) { continue; }
    let q = env.shadowMatrix[c] * vec4f(p, 1.0);
    let uv = q.xy * vec2f(0.5, -0.5) + 0.5;
    if (any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { continue; }
    near = sunTap(tShadow, sShadow, uv, c, q.z + 0.3 / env.shadowInfo[c].y, env.counts);
    break;
  }
  let far = sunReach(tReach, sLinear, p);
  return near * far.y * select(1.0, far.x, z > 260.0);
}
/** Light of the nearest lanterns and fires on drops or smoke at p. */
fn lampsAt(p: vec3f, soft: f32) -> vec3f {
  var sum = vec3f(0.0);
  for (var i = 0u; i < min(u32(env.counts.x), 16u); i++) {
    let o = lamps[i].pos - p; let d2 = dot(o, o); let r2 = sq(lamps[i].reach * 1.3);
    if (d2 < r2) { sum += lamps[i].color * sq(1.0 - d2 / r2) / (d2 + soft); }
  }
  return sum;
}
/** The sky's light, paler than the clear sky: half of what a cloud of drops sees is lit cloud. */
fn skyOn() -> vec3f { return mix(vec3f(luma(env.skyLight.rgb)), env.skyLight.rgb, 0.6); }
/** The air between the lens and a place z metres deep: light it adds, and what gets through (as mistAt in wgsl/air/march.ts). */
fn airTo(px: vec2f, z: f32) -> vec4f {
  let k = log(max(z, 0.5) / 0.5) / log(18000.0) - 0.5 / f32(textureDimensions(tMist).z);
  let v = textureSampleLevel(tMist, sLinear, vec3f(px * view.size.zw, k), 0.0);
  return mix(vec4f(0.0, 0.0, 0.0, 1.0), v, sat(z / 0.5));
}
fn flatWind() -> vec3f { return vec3f(job.wind.x, 0.0, job.wind.y); }
/** Light and cover in front of the picture, and how fast it changes (0 still, 1 new every frame) for the smoothing over time. */
struct Laid { @location(0) color: vec4f, @location(1) lively: f32 }
fn hazed(c: vec4f, px: vec2f, dist: f32, d: vec3f) -> vec4f {
  let air = airTo(px, dist * dot(d, view.forward.xyz));
  return vec4f(c.rgb * air.a + air.rgb * c.a, c.a);
}
`;

/**
 * Water that has left its lip. Its lumps are told apart by when they left: as they fall faster they draw out by themselves.
 * c: how dense, how wide the stream is that runs to the lip (0: none is seen), how far beside the middle it comes.
 */
export const FALL = /* wgsl */ `
${FX_HEAD}
${touchWgsl("env")}
/**
 * A hand held into the falling water: it breaks on it, parts to both sides and closes again further down. side, h: the place
 * in the curtain, o: the hand's, hold: how many seconds it stays there; how much of the water is left (x) and how much is
 * heaped up beside the gap (y).
 */
fn handIn(side: f32, h: f32, o: Off, since: f32, wide: f32, hold: f32, t: Thing) -> vec2f {
  let under = h - o.h;
  if (since <= 0.0 || abs(o.out) > 14.0 || under < -1.2 * wide || o.h > t.a.y) { return vec2f(1.0, 0.0); }
  // The gap runs down as fast as the water does; the wake is widest an arm's length under the hand.
  let down = max(under, 0.0); let past = since - down / 15.0;
  let came = smoothstep(0.0, min(0.5, 0.15 + hold), past) * (1.0 - smoothstep(hold, hold + 0.9, past));
  let half = wide * (0.75 + 0.9 * (1.0 - exp(-down / (2.2 * wide)))) * exp(-down / (13.0 * wide));
  let x = abs(side - o.side) / max(half, 0.05); let top = smoothstep(-1.0, 0.1, under / wide + 0.55 * x * x);
  let gap = came * top * smoothstep(1.05, 0.62, x) * smoothstep(0.10, 0.45, half / wide);
  return vec2f(1.0 - 0.96 * gap, came * top * exp(-sq((x - 1.18) / 0.26)) * smoothstep(0.10, 0.45, half / wide));
}
/** All hands at once: a tap holds it there for some seconds, the pointer that goes by only for as long as it is over a place. */
fn hands(q: Off, t: Thing, now: f32) -> vec2f {
  var left = vec2f(1.0, 0.0);
  for (var i = 0; i < i32(env.touched.y); i++) {
    if (env.tapKind[i] != TAP_FALL) { continue; }
    let age = now - env.taps[i].w; let k = 1.0 - smoothstep(2.3, 3.9, age);
    let a = handIn(q.side, q.h, offLip(env.taps[i].xyz, t), age, 1.5 * k + 0.02, 9.0, t); left = vec2f(left.x * a.x, max(left.y, a.y));
  }
  for (var i = 0; i < i32(env.touched.x); i++) {
    // Where the pointer's rays go through this curtain, at the stretch's begin and end.
    let e = offLip(env.breathEye[i].xyz, t); let begin = env.breathFrom[i]; let axis = env.breathAxis[i].xyz + t.at.xyz;
    let d0 = offLip(axis + begin.xyz, t); let d1 = offLip(axis + env.breathTo[i].xyz, t);
    let s0 = (q.out - e.out) / select(d0.out, 1e-3, abs(d0.out) < 1e-3); let s1 = (q.out - e.out) / select(d1.out, 1e-3, abs(d1.out) < 1e-3);
    if (min(s0, s1) <= 0.0 || max(s0, s1) > 220.0) { continue; }
    let a0 = vec2f(e.side + d0.side * s0, e.h + d0.h * s0); let way = vec2f(e.side + d1.side * s1, e.h + d1.h * s1) - a0;
    // What went by over a place matters to it, more than what went by beside it.
    let flat0 = vec2f(1.0, 0.15); let u = way * flat0; let k = sat(dot((vec2f(q.side, q.h) - a0) * flat0, u) / max(dot(u, u), 1e-4));
    let at = a0 + way * k; let long = env.breathEye[i].w - begin.w;
    // As wide on the picture as everywhere else, near and far.
    let wide = clamp(0.5 * env.breathAxis[i].w * mix(s0, s1, k), 0.9, 2.2); let hold = clamp(2.0 * wide * long / max(length(way), 0.1), 0.08, 0.7);
    let a = handIn(q.side, q.h, Off(at.x, 0.0, at.y), now - begin.w - long * k, wide, hold, t);
    left = vec2f(min(left.x, mix(1.0, a.x, 0.8)), max(left.y, 0.6 * a.y));
  }
  return left;
}
const G = 9.81;
const SPREAD = array<f32, 3>(0.84, 1.0, 1.16); const WHOLE = array<f32, 3>(-0.30, 0.16, 0.16); const PARTED = array<f32, 3>(1.8, 1.6, 0.9);
const DENSE = array<f32, 3>(1.9, 4.4, 1.5); const VEIL = array<f32, 3>(0.0, 0.85, 0.45); const MOST = array<f32, 3>(0.95, 0.97, 0.55); const LIT = array<f32, 3>(1.0, 0.90, 0.66);
struct Off { side: f32, out: f32, h: f32 }
fn offLip(p: vec3f, t: Thing) -> Off {
  let r = p - t.at.xyz; let o = vec3f(t.b.x, 0.0, t.b.y);
  return Off(dot(r, vec3f(o.z, 0.0, -o.x)), dot(r, o), -r.y);
}
/** Seconds of falling after h metres, slowed by the air to \`top\` metres a second at most. */
fn fallTime(h: f32, top: f32) -> f32 { let x = exp(min(G * max(h, 0.0) / (top * top), 30.0)); return top / G * log(x + sqrt(max(x * x - 1.0, 0.0))); }
/** How far out it is h metres under the lip. With a stream behind it, it leaves the bed level, BED metres over the lip and 1.2 behind it. */
const BED = 2.0;
fn sheetOut(h: f32, t: Thing) -> f32 { return select(t.a.z * fallTime(h + 0.4, t.a.w) - 0.35 * t.b.w, t.a.z * fallTime(h + BED, t.a.w) - 1.2, t.c.y > 0.0); }
/** Clumps that shoot down ahead of the rest: a blunt head, and a tail that thins out above it. Around 0. */
fn darts(side: f32, left: f32, k: f32, g: f32, bent: f32) -> f32 {
  let x = side / (1.5 * g) + k * 0.37 + bent; let i = floor(x); let u = abs(fract(x) - 0.5);
  let r = more(i, k + 3.0); let z = left * mix(0.75, 1.2, r) + r * 17.0; let q = fract(z);
  let wide = 0.10 + 0.40 * sqrt(q);
  return smoothstep(1.0, 0.15, u / wide) * smoothstep(0.0, 0.07, q) * exp(-1.9 * q) * (1.0 - q) * (0.55 + 0.9 * more(i + floor(z) * 7.3, k)) - 0.16;
}
fn lumps(side: f32, left: f32, f: f32, k: f32, g: f32, lod: f32) -> f32 {
  // They overtake the water ahead of them, so their fronts are steep and their tails long.
  let c0 = noiseAt(vec3f(side / (9.0 * g) + k * 0.31, left * 0.13, k * 0.37 + 0.3), lod);
  let run = left + c0.b * 1.2 + 0.16 * abs(fract(side / (2.1 * g) + c0.a * 0.7 + k * 0.4) - 0.5);
  let c1 = noiseAt(vec3f(side / (6.5 * g) + c0.a * 0.12 + k * 0.23, run * 0.40, k * 0.41), lod);
  // Drawn out too far, a streak breaks up again: finer in time the further down.
  let late = smoothstep(0.06, 0.45, f);
  let torn = noiseAt(vec3f(side / (3.4 * g) + c1.b * 0.12 + k * 0.7, run * mix(0.95, 1.10, k * 0.5), k * 0.77 + 0.7), lod);
  let finer = noiseAt(vec3f(side / (2.5 * g) + c1.b * 0.16 + k * 0.5, run * 2.4, k * 0.53 + 0.2), lod);
  let ropes = darts(side, left, k, g, c0.a * 1.6) * smoothstep(0.05, 0.30, f) * (1.0 - 0.45 * smoothstep(0.55, 1.0, f));
  return c1.r * 1.15 + c1.b * 1.5 + mix(torn.g * 0.9 + torn.a * 0.8, finer.g * 1.3 + finer.a * 0.7 + torn.a * 0.6, late) + ropes * 1.35;
}
/** The drops a rope is made of, as streaks a hand wide and an arm long: around 0. Without them its white is a smooth skin, as if poured from a can. */
fn drops(side: f32, left: f32, k: f32, g: f32, lod: f32) -> f32 {
  let n = noiseAt(vec3f(side / (1.9 * g) + k * 0.31, left * 2.4, k * 0.61 + 0.11), lod);
  return n.g * 1.3 + n.a * 1.0;
}
/** The stream above the lip: its level under the lip's own (negative: above it) at a place before or behind it. It bends into the fall. */
fn bedAt(out: f32, t: Thing) -> f32 { return -BED + 0.03 * min(out + 1.2, 0.0) + 0.5 * G * sq(max(out + 1.2, 0.0) / t.a.z); }
/** Sunlight on the water. The shade of a far ridge has a soft edge metres wide, and drops pass light on: never a line across. */
fn softSun(p: vec3f, across: vec3f, tall: f32, noise: f32) -> f32 {
  var sum = 0.0; var all = 0.0;
  for (var i = 0; i < 7; i++) {
    let e = (f32(i) + noise) / 3.5 - 1.0; let w = 1.0 - abs(e) * 0.85;
    sum += w * sunAt(p + vec3f(0.0, e * tall, 0.0) + across * (fract(noise * 3.7 + f32(i) * 0.618) - 0.5) * tall * 0.6); all += w;
  }
  return sum / all;
}
@fragment fn fall(v: Box) -> Laid {
  let t = things[v.i];
  let depth = textureLoad(tDepth, vec2i(v.at.xy), 0);
  let r = rayTo(v.at.xy, depth, t);
  if (r.near >= r.far) { discard; }
  // Where the way meets the curtain: a few steps of Newton along it.
  let eye = view.eye.xyz; let g = t.b.w; let veil = t.b.z; let now = job.wind.w;
  let a = offLip(eye, t); let b = offLip(eye + r.d, t);
  let dOut = b.out - a.out; let dH = b.h - a.h; let dSide = b.side - a.side;
  var x = clamp((sheetOut(0.5 * t.a.y, t) - a.out) / select(dOut, -1e-3, abs(dOut) < 1e-3), r.near, r.far * 1.5);
  var slope = dOut;
  for (var k = 0; k < 5; k++) {
    let h = a.h + dH * x;
    slope = dOut - dH * (sheetOut(h + 0.5, t) - sheetOut(h - 0.5, t));
    slope = select(slope, -0.2, abs(slope) < 0.2);
    x = clamp(x - (a.out + dOut * x - sheetOut(h, t)) / slope, 0.1, 5000.0);
  }
  // Seen from above: the stream that comes to the lip. A few steps until the ray is under its level.
  var bed = -1.0; let bedded = t.c.y > 0.0;
  if (bedded) {
    let p0 = (-2.5 - a.h) / select(dH, 1e-3, abs(dH) < 1e-3); let p1 = (0.3 - a.h) / select(dH, 1e-3, abs(dH) < 1e-3);
    let q0 = (-11.0 - a.out) / select(dOut, 1e-3, abs(dOut) < 1e-3); let q1 = (0.9 - a.out) / select(dOut, 1e-3, abs(dOut) < 1e-3);
    let from_ = max(max(min(p0, p1), min(q0, q1)), 0.1); let to = min(min(max(p0, p1), max(q0, q1)), r.limit);
    if (from_ < to) {
      var before = -1.0; let step = (to - from_) / 12.0;
      for (var i = 0; i <= 12; i++) {
        let s = from_ + f32(i) * step; let under = a.h + dH * s - bedAt(a.out + dOut * s, t);
        if (under >= 0.0) { if (i > 0) { bed = s - step * under / max(under - before, 1e-4); } break; }
        before = under;
      }
    }
  }
  let h0 = a.h + dH * x; let f0 = sat(h0 / t.a.y); let side0 = a.side + dSide * x;
  let falls = h0 > -1.5 && h0 < t.a.y + 2.0 && abs(side0) < 0.5 * t.a.x + 5.0 * g + 0.07 * h0;
  if (!falls && bed < 0.0) { discard; }
  let tau0 = fallTime(h0, t.a.w);
  let px = x / (view.proj.y * 0.5 * view.size.y);
  let lod = clamp(log2(px * 128.0 / (2.8 * g)) - 0.4, 0.0, 4.0);
  // The rock at the lip parts the water into a few strands that stay where they are and wander a little.
  let lane = noiseAt(vec3f(side0 / (12.0 * g) + t.half.w, 0.17 + f0 * 0.06, (now - tau0) * 0.018), 0.0);
  let wide = noiseAt(vec3f(h0 / (31.0 * g), 0.3 + t.half.w, (now - tau0) * 0.02), 0.0);
  let half = 0.5 * t.a.x * (0.90 + 0.55 * wide.b) + 0.028 * h0; let shift = wide.a * 0.05 * h0 + t.c.z * exp(-max(h0, 0.0) / (9.0 * g));
  // It leaves the rock in a few places, not along a ruler, and spreads from there.
  let spread = mix(0.62, 1.0, smoothstep(0.0, 7.0 * g, h0)); let half1 = half * spread;
  let brim = select(g * (0.9 * sq(side0 / max(half1, 0.5)) + 2.2 * (lane.r + 0.5 * lane.a) + 0.25), -4.0, bedded);
  // Light: the open sky in front and above, the sun if it still reaches here, and the lanterns.
  let o = vec3f(t.b.x, 0.0, t.b.y); let across = vec3f(o.z, 0.0, -o.x);
  let mid = eye + r.d * select(bed, x, falls);
  let sunny = env.sunLight.rgb * softSun(mid + o * 1.6 + vec3f(0.0, select(1.0, 0.0, falls), 0.0), across, select(1.5, 5.5 + 2.0 * g, falls), ign(v.at.xy, u32(env.clock.y)));
  // White water sends back no more than white stone would, and between its walls it sees half the sky. One that hangs free
  // (c.w) has all of it, and the white cloud below.
  let day = skyOn(); let sky = mix(day, vec3f(luma(day)), 0.42) * mix(mix(0.90, 0.70, f0), 1.7, t.c.w); let warm = lampsAt(mid + o * 1.4, 8.0);
  // It comes in pulses: a fuller wave leaves the lip, a thinner one follows.
  let beat = noiseAt(vec3f(side0 / (55.0 * g) + 0.21, (now - tau0) * 0.17, t.half.w), 0.0);
  let surge = clamp(1.05 + 2.0 * beat.b + 1.0 * beat.r, 0.62, 1.7);
  // From afar a lump is smaller than a pixel: what is left is a white veil with a few long streaks, soft at its sides.
  let afar = smoothstep(0.06, 0.20, px / g);
  let glow = normalize(vec3f(env.day.x, 0.75, env.day.z) + o * 0.5);
  var light = vec3f(0.0); var cover = 0.0;
  if (bed > 0.0 && bed < r.limit) {
    let q = offLip(eye + r.d * bed, t); let back = max(-0.6 - q.out, 0.0);
    // It gathers from a wide shallow bed into the notch, dark and clear at first, white where it draws together.
    let wander = noiseAt(vec3f(q.out / 14.0, 0.37 + t.half.w, 0.2), 0.0);
    let half2 = 0.5 * t.c.y * (0.86 + 0.030 * back + 0.9 * wander.b); let off = abs(q.side - t.c.z - wander.a * 0.35 * back);
    let run = back + now * 2.4;
    let w = noiseAt(vec3f(q.side / 5.0, run / 15.0, 0.4), 0.5); let w2 = noiseAt(vec3f(q.side / 2.2 + w.b * 0.2, run / 5.5, 0.8), 1.0);
    let foam = sat(0.20 + w.r * 1.7 + w2.g * 1.5 + 0.55 * exp(-back / 1.6) - 0.03 * back);
    // Shallow at its edges and where stones come near its face.
    let a0 = smoothstep(0.0, 0.8, half2 - off + w2.b * 0.9) * smoothstep(0.0, 0.35, (r.limit - bed) * max(-r.d.y, 0.12)) * smoothstep(10.0, 5.0, back) * (0.55 + 0.43 * foam) * smoothstep(0.3, -0.7, q.h);
    // Looked at flat, or from below, what shows is the face that drops to the lip: it thins out upwards in ragged streaks, and
    // only the last metres behind it show at all. Whole, it was a slab with four straight sides.
    let level = 1.0 - smoothstep(0.02, 0.35, -r.d.y); let reach = mix(10.0, 3.0, level) + 3.0 * (w.r + w2.g);
    let torn = smoothstep(-2.1, -0.3, q.h + 1.8 * w2.r) * sat(0.75 + 1.5 * w2.g + 0.8 * w.a);
    let up = pow(1.0 - sat(-r.d.y), 4.0);
    // Seen flat it mirrors a little sky and no more, and far back, between its walls, it gets little of either: lit
    // like the open water under it, it was a white box on the lip at dusk.
    let lit = mix(0.30, 1.0, smoothstep(0.0, 7.0, back)) * (sky * (0.06 + 0.34 * foam + 0.06 * up) + sunny * (0.02 + 0.20 * foam)) + warm * 0.08;
    let a1 = a0 * smoothstep(reach, 0.2 * reach, back) * mix(1.0, torn, level);
    light += a1 * lit * mix(vec3f(0.62, 0.84, 0.90), vec3f(1.0), foam); cover += a1;
  }
  if (falls) {
  // Three curtains, front to back: lumps thrown clear, the body of ropes, and the thin sheet that keeps to the rock.
  for (var i = 0; i < 3; i++) {
    let k = f32(i);
    let gap = (1.0 - k) * (0.28 + 0.022 * h0) * (0.5 + 0.5 * g) + lane.b * 0.05 * h0;
    let s = x + gap / slope;
    if (s <= 0.1 || s >= r.limit) { continue; }
    let q = offLip(eye + r.d * s, t);
    if (q.h < select(-0.3, -1.2, bedded) || q.h > t.a.y + 0.6) { continue; }
    let f = sat(q.h / t.a.y); let left = now - fallTime(q.h, t.a.w) * mix(1.0, 1.06, k * 0.5);
    let edge = (half1 * SPREAD[i] - abs(q.side - shift)) / (0.40 * g + 0.05 * q.h);
    if (edge < -0.4) { continue; }
    let w0 = lumps(q.side, left, f, k, g, lod);
    let e = 0.24 * g; let w1 = lumps(q.side + e, left, f, k, g, lod + 0.5);
    // Whole at the lip, in ropes below, more and more spray on the way down.
    let open = smoothstep(0.0, 0.12, f);
    let body = mix(select(0.72, 0.95, bedded), WHOLE[i], open) + lane.b * mix(0.4, PARTED[i], open);
    let m = body + w0 * mix(0.35, 1.0, open) + min(edge, 1.0) * 0.6 - 0.45;
    // Drops hide what is behind them the more of them there are: thick in the ropes, clear between and beside them.
    let fine = clamp(1.0 + 2.6 * drops(q.side + w0 * 0.25 * g, left, k, g, lod + 0.6) * open, 0.12, 2.6);
    var a0 = (1.0 - exp(-surge * fine * (DENSE[i] * sq(max(m + 0.16, 0.0)) + VEIL[i] * open * sat(0.75 + 1.6 * lane.b + 0.5 * w0)))) * MOST[i];
    a0 = mix(a0, sat(0.60 + lane.b * 0.9 + lane.r * 0.5) * smoothstep(-0.2, 1.6, edge) * MOST[i] * 0.75, afar);
    a0 *= select(smoothstep(-0.25 * g, 0.55 * g, q.h - brim), smoothstep(-1.1, -0.1, q.h), bedded) * (1.0 - veil * smoothstep(0.05, 0.85, f)) * smoothstep(-0.4, mix(0.3, 1.9, open), edge + w0 * 0.5 * open);
    // Smooth where it leaves the rock, and as clear as glass. The air it takes in on the way makes it white.
    let white = smoothstep(0.0, 0.17, f + w0 * 0.05);
    a0 *= mix(0.62, 1.0, white);
    if (env.touched.x + env.touched.y > 0.0) { let hand = hands(q, t, now); a0 = min(a0 * hand.x * (1.0 + 0.9 * hand.y) + 0.35 * hand.y * MOST[i] * smoothstep(-0.4, 0.4, edge), 0.98); }
    // Where it strikes rock or pool it bursts: no cut line, only spray.
    a0 *= smoothstep(0.0, 0.9 * g, r.limit - s);
    if (a0 < 0.004) { continue; }
    // Each lump is round: bright where it faces the light, dark in the folds and where it is thin.
    let lean = clamp((w1 - w0) / e * 0.27 * g, -1.1, 1.1) * mix(0.3, 1.0, open) * (1.0 - afar);
    let n = normalize(o + across * -lean + vec3f(0.0, clamp(w0, -0.5, 0.6) * 0.8 + 0.12, 0.0));
    let face = sat(0.5 + 0.5 * dot(n, glow));
    let thick = mix(smoothstep(-0.05, 1.15, m) * mix(0.62, 1.0, sat(fine * 0.7)), 0.78, afar);
    var lit = sky * (0.09 + 0.62 * face * face) * mix(0.42, 1.0, thick) * 0.80;
    lit += sunny * (0.05 + 0.38 * sq(sat(dot(n, env.sunDir.xyz) * 0.7 + 0.35))) * mix(0.32, 1.0, thick);
    lit += warm * (0.05 + 0.18 * thick);
    lit *= mix(vec3f(0.72, 0.88, 0.94), vec3f(1.0), thick) * mix(vec3f(0.36, 0.47, 0.52), vec3f(1.0), white) * LIT[i];
    light += (1.0 - cover) * a0 * lit; cover += (1.0 - cover) * a0;
  }
  // The breath of fine drops around it, thicker the further it has fallen.
  if (x < r.limit) {
    let soft = exp(-sq(max(abs(side0) - half * 0.7, 0.0) / (1.0 * g + 0.055 * h0)));
    let mist = soft * (0.10 + 0.44 * f0 + 0.6 * veil * f0) * sat(0.72 + wide.r * 1.5 + lane.r) * smoothstep(0.0, 0.12, f0);
    light += (1.0 - cover) * mist * (sky * 0.36 + sunny * 0.13 + warm * 0.14); cover += (1.0 - cover) * mist;
  }
  }
  // One that hangs free (c.w) never comes down: it thins away on the wind.
  let live = job.live[v.i].x * mix(1.0, sq(smoothstep(1.0, 0.35, f0 + 0.10 * lane.r)), t.c.w);
  if (cover * live < 0.004) { discard; }
  return Laid(hazed(vec4f(light * live, cover * live), v.at.xy, select(bed, x, falls), r.d), job.size.w * mix(0.42, 0.14, afar) * sat(cover * 3.0));
}
`;

/** Fire: gas that glows where it burns. Marched through, so tongues pass behind one another. */
export const FLAME = /* wgsl */ `
${FX_HEAD}
@fragment fn flame(v: Box) -> Laid {
  let t = thingNow(v.i);
  let depth = textureLoad(tDepth, vec2i(v.at.xy), 0);
  let r = rayTo(v.at.xy, depth, t);
  if (r.near >= r.far) { discard; }
  let wide = t.a.x * 0.5; let tall = t.a.y; let now = job.wind.w; let seed = t.half.w;
  // Only the round part of the box that can hold fire.
  let o = view.eye.xyz - t.at.xyz; let qa = max(dot(r.d.xz, r.d.xz), 1e-5); let qb = dot(o.xz, r.d.xz); let disc = qb * qb - qa * (dot(o.xz, o.xz) - sq(wide * 1.45));
  if (disc <= 0.0) { discard; }
  let first = max(r.near, (-qb - sqrt(disc)) / qa); let last = min(r.far, (-qb + sqrt(disc)) / qa);
  if (first >= last) { discard; }
  let n = i32(mix(12.0, 34.0, job.size.z)); let ds = (last - first) / f32(n);
  let noise = ign(v.at.xy, u32(env.clock.y));
  // Fire of any size burns alike, only slower when it is large: its tongues rise as fast as a stone falls from them.
  let rate = sqrt(9.81 / max(things[v.i].a.y, 0.5));
  // A small one is thin and clear, a large one full of glowing soot.
  let small = clamp(sqrt(wide / 2.8), 0.4, 1.0);
  var light = vec3f(0.0); var through = 1.0;
  let pull = flatWind() * job.wind.z * 0.42;
  let px = first / (view.proj.y * 0.5 * view.size.y) / wide;
  let lod = clamp(log2(px * 80.0), 0.0, 4.0);
  // No detail finer than a step: it would be hit and missed by turns, and draw dots.
  let lodLick = max(lod, log2(ds / wide * 38.0) - 1.0); let lodCurl = max(lod, log2(ds / wide * 79.0) - 1.0);
  for (var i = 0; i < n; i++) {
    // Each step has its own throw: one for all of them would draw a grid at the flame's edge.
    let p = view.eye.xyz + r.d * (first + (f32(i) + fract(noise + f32(i) * 0.618)) * ds) - t.at.xyz;
    let y = p.y / tall;
    if (y < -0.12 || y > 1.25) { continue; }
    var q = (p - pull * tall * 0.45 * y * y) / wide;
    // The whole fire sways and pulses; the higher, the more its tongues go their own ways.
    let up = now * rate;
    let sway = noiseAt(vec3f(seed, y * 0.35 - up * 0.13, seed * 3.1), 0.0);
    q.x += (sway.b * 1.5 + 0.05) * y; q.z += sway.a * 0.9 * y;
    let turn = noiseAt(vec3f(q.x * 0.17 + seed, y * 0.30 * tall / wide * 0.6 - up * 0.21, q.z * 0.17), lod);
    q.x += turn.b * 1.7 * y * (1.0 + y); q.z += (turn.r + turn.a) * 0.8 * y * (1.0 + y);
    let lick = noiseAt(vec3f(q.x * 0.30 + seed * 2.0, y * 0.26 * tall / wide * 0.6 - up * 0.30, q.z * 0.30), lodLick);
    let curl = noiseAt(vec3f(q.x * 0.62 + lick.b * 0.2, y * 0.62 * tall / wide * 0.6 - up * 0.52, q.z * 0.62 + seed), lodCurl);
    let r0 = length(q.xz);
    // Full at the coals, drawn in as the air is pulled in from the sides, ragged above.
    let shape = mix(1.0, 0.74, smoothstep(0.0, 0.30, y)) * (1.0 - 0.72 * smoothstep(0.25, 1.15, y));
    var f = min(shape - r0, 0.55) + (lick.r * 1.6 + lick.b * 1.0) * (0.18 + 1.30 * y) + (curl.g * 1.3 + curl.a * 0.7) * (0.12 + 0.42 * y) - y * 0.42 + 0.14;
    if (f < -0.02) { continue; }
    // It burns in the skin where gas and air meet; the inside is thinner and shows what is behind.
    let foot = smoothstep(0.0, 0.15, y + 0.10 + (lick.g + curl.r) * 0.35);
    // Never thinner than a step, or steps would hit and miss it by turns.
    let skin = smoothstep(-0.02, 0.09 + 0.20 * max(y, 0.0) + 1.1 * ds / wide, f) * (1.0 - 0.86 * smoothstep(0.12, 0.50, f)) * foot;
    let hot = sat(1.04 - 0.78 * y + curl.g * 0.9 + lick.a * 0.6) * smoothstep(-0.02, 0.22, f);
    let color = mix(mix(vec3f(0.70, 0.060, 0.004), vec3f(1.0, 0.27, 0.022), smoothstep(0.05, 0.38, hot)), vec3f(1.0, 0.46, 0.095), smoothstep(0.45, 1.0, hot * t.a.z * 0.9));
    let glow = skin * (0.28 + 3.8 * hot * hot) * smoothstep(1.25, 0.9, y) * t.a.z;
    let step = ds / wide;
    light += through * color * glow * step * 2.6 * small;
    through *= exp(-skin * step * 2.8 * small);
  }
  let live = job.live[v.i].x;
  let cover = (1.0 - through) * live;
  light *= live * mix(0.55, 1.0, job.size.y);
  let bright = max(light.r, max(light.g, light.b));
  if (bright + cover < 0.004) { discard; }
  return Laid(hazed(vec4f(light, cover), v.at.xy, first, r.d), job.size.w * 0.34 * sat(bright * 1.1));
}
`;

/** Smoke, steam, spray and haze, and the shower that carries the rainbow. Drawn at half the size: they have no hard edges of their own. */
export const PUFF = /* wgsl */ `
${FX_HEAD}
struct Soft { @location(0) color: vec4f, /** middle and beginning of it, times cover; how lively, times cover; cover */ @location(1) at: vec4f }
/** Where the middle of a column is at height h, and how wide it is there. */
fn columnAt(h: f32, t: Thing) -> vec4f {
  let f = sat(h / t.a.z); let now = job.wind.w; let r = mix(t.a.x, t.a.y, pow(f, 0.85));
  let left = now - h / t.a.w;
  // The wind takes it more the longer it has been in the air, and in gusts.
  let gust = 1.0 + 0.22 * sin(left * 0.31 + t.half.w * 9.0) + 0.1 * sin(left * 0.83);
  let bend = vec2f(sin(left * 0.47 + t.half.w * 7.0) + 0.5 * sin(left * 1.03 + 1.0), cos(left * 0.41 + t.half.w * 5.0) + 0.5 * sin(left * 0.89 + 2.0)) * r * 0.30 * f;
  let o = job.wind.xy * t.b.z * pow(f, 1.45) * gust + bend;
  return vec4f(o.x, h, o.y, r);
}
fn columnDense(p: vec3f, t: Thing, lod: f32, fine: bool) -> f32 {
  let q = p - t.at.xyz; let h = q.y;
  if (h < 0.0 || h > t.a.z) { return 0.0; }
  let f = h / t.a.z; let c = columnAt(h, t);
  let w = vec3f(q.x - c.x, h - t.a.w * job.wind.w, q.z - c.z);
  let d = 1.0 - length(w.xz) / c.w;
  if (d < -0.75) { return 0.0; }
  let g = t.b.y * 4.0; let grow = 1.0 / (1.0 + 1.7 * f);
  let turned = vec3f(w.x * grow + t.half.w * 11.0, w.y * 0.72, w.z * grow) / g;
  let a = noiseAt(turned + vec3f(0.0, w.x * 0.10 / g, 0.0), lod);
  // The middle of it is closed: seen from behind, against the bright sky, its holes showed.
  var v = d * 1.35 + 2.8 * max(d - 0.15, 0.0) + a.r * 2.7 + a.b * 0.9; var thread = 0.0;
  if (fine) { let b = noiseAt(turned * 2.7 + a.b * 0.25, lod + 1.0); v += b.g * 2.3 + b.a * 0.5; thread = b.a * 1.3 + a.a * 0.6; }
  // Billows with an edge of their own, not a fog that thins out; and what is torn off them hangs beside them in threads.
  return t.b.x * max(smoothstep(0.16, 0.50, v), 0.13 * smoothstep(-0.20, 0.32, v + thread)) * mix(1.0, 0.26, pow(f, 0.7)) * smoothstep(0.0, 0.03, f) * smoothstep(1.0, 0.55, f);
}
/** Spray thrown out of one place: every puff grows as it goes. Two takes of it, each fading while the other is young. */
fn blastDense(p: vec3f, t: Thing, lod: f32, fine: bool) -> f32 {
  let q = p - t.at.xyz; let e = q / t.a.xyz;
  if (e.y < -0.12 || e.y > 1.1) { return 0.0; }
  let r = length(vec3f(e.x, max(e.y, 0.0) * 0.92, e.z));
  if (r > 1.15) { return 0.0; }
  let every = 2.4; let clock = job.wind.w / every; var sum = 0.0;
  for (var k = 0; k < 2; k++) {
    let age = fract(clock + 0.5 * f32(k)); let lap = floor(clock + 0.5 * f32(k));
    let size = t.b.y * 4.0 * (0.62 + 0.95 * age);
    let u = q / size + vec3f(lap * 0.37, -age * 0.16 + f32(k) * 0.41, lap * 0.61);
    let a = noiseAt(u, lod);
    var v = a.r * 2.1 + a.b * 0.8;
    if (fine) { let b = noiseAt(u * 2.6 + 0.3, lod + 1.4); v += b.g * 1.0; }
    sum += v * (1.0 - abs(2.0 * age - 1.0));
  }
  // Heavy and white where the water strikes, thrown up in the middle, creeping out over the pool at its rim.
  let low = exp(-sq(max(q.y, 0.0) / (0.42 * t.a.y)));
  let core = exp(-dot(q.xz, q.xz) / sq(0.40 * t.a.x));
  let body = 1.0 - r * 1.25 - 0.25 * (1.0 - low) + 0.35 * core * low;
  return t.b.x * smoothstep(-0.05, 0.75, body + sum * 0.95) * (0.055 + 1.6 * core * low + 0.26 * low * sat(1.0 - r)) * sat((1.1 - r) * 3.0) * smoothstep(-0.12, 0.0, e.y);
}
fn bankDense(p: vec3f, t: Thing, lod: f32, fine: bool) -> f32 {
  let q = p - t.at.xyz; let e = abs(q) / t.a.xyz;
  let inside = (1.0 - smoothstep(0.45, 1.0, e.x)) * (1.0 - smoothstep(0.45, 1.0, e.z)) * (1.0 - smoothstep(0.35, 1.0, e.y));
  if (inside <= 0.0) { return 0.0; }
  let w = (q - flatWind() * t.a.w * job.wind.w) * vec3f(1.0, 1.7, 1.0) / (t.b.y * 4.0) + t.half.w;
  let a = noiseAt(w + vec3f(0.0, -job.wind.w * 0.008, 0.0), lod);
  var v = 0.40 + a.b * 2.6 + a.r * 0.7;
  if (fine) { v += noiseAt(w * 2.9 + a.b * 0.3, lod + 1.4).a * 0.9; }
  return t.b.x * inside * sq(sat(v)) * 1.6;
}
fn denseAt(kind: u32, p: vec3f, t: Thing, lod: f32, fine: bool) -> f32 {
  if (kind == 2u) { return columnDense(p, t, lod, fine); }
  if (kind == 3u) { return blastDense(p, t, lod, fine); }
  return bankDense(p, t, lod, fine);
}
@fragment fn puff(v: Box) -> Soft {
  let t = things[v.i]; let kind = u32(t.mid.w);
  let corner = vec2i(floor(v.at.xy) * job.size.x); let last = vec2i(view.size.xy) - 1;
  let deep = min(min(textureLoad(tDepth, min(corner, last), 0), textureLoad(tDepth, min(corner + vec2i(1, 0), last), 0)),
                 min(textureLoad(tDepth, min(corner + vec2i(0, 1), last), 0), textureLoad(tDepth, min(corner + 1, last), 0)));
  let px = v.at.xy * job.size.x;
  var r = rayTo(px, deep, t);
  if (r.near >= r.far) { discard; }
  let eye = view.eye.xyz; let noise = ign(v.at.xy, u32(env.clock.y));
  if (kind == 2u) {
    // Only the part of the box round the column itself: a cylinder about a line leaning with it.
    let foot = t.at.xyz; let head = foot + columnAt(t.a.z, t).xyz;
    let axis = normalize(head - foot); let o = eye - foot;
    let dp = r.d - axis * dot(r.d, axis); let op = o - axis * dot(o, axis);
    let wide = t.a.y * 1.55 + t.b.z * 0.22; let qa = max(dot(dp, dp), 1e-5); let qb = dot(op, dp); let disc = qb * qb - qa * (dot(op, op) - wide * wide);
    if (disc <= 0.0) { discard; }
    r.near = max(r.near, (-qb - sqrt(disc)) / qa); r.far = min(r.far, (-qb + sqrt(disc)) / qa);
    if (r.near >= r.far) { discard; }
  }
  let live = job.live[v.i].x;
  var lod = clamp(log2(r.near * job.size.x / (view.proj.y * 0.5 * view.size.y) * 128.0 / (t.b.y * 4.0)), 0.0, 4.0);
  let c = dot(r.d, env.sunDir.xyz);
  let glare = 0.62 * lobe(c, 0.62) + 0.30 * lobe(c, -0.12) + 0.05;
  let sky = skyOn() * select(select(0.40, 0.20, kind == 2u), 0.30, kind == 3u);
  let n = i32(mix(7.0, select(select(11.0, 9.0, kind == 4u), 24.0, kind == 2u), job.size.z)); let ds = (r.far - r.near) / f32(n);
  // No detail finer than the steps can follow, or it shows as a weave.
  if (kind == 2u) { lod = clamp(max(lod, log2(ds * 32.0 / t.b.y) - 2.3), 0.0, 4.0); }
  var light = vec3f(0.0); var through = 1.0; var mid = 0.0; var start = 0.0; var weight = 0.0;
  for (var i = 0; i < n; i++) {
    // Each step has its own throw: one for all of them would weave a cloth pattern into the smoke.
    let s = r.near + (f32(i) + fract(noise + f32(i) * 0.618)) * ds;
    let p = eye + r.d * s;
    let sigma = denseAt(kind, p, t, lod, true) * live;
    if (sigma < 1e-4) { continue; }
    let toSun = t.b.y * 0.9;
    // Shadows in smoke have no edge: each step asks a little beside itself.
    let turn = 6.2832 * fract(noise + f32(i) * 0.618); let stray = vec3f(cos(turn), 1.6 * (fract(noise * 5.7 + f32(i) * 0.414) - 0.5), sin(turn)) * 0.55 * t.b.y;
    var shade = 1.0; var above = 1.0;
    if (kind != 4u) {
      shade = exp(-denseAt(kind, p + env.sunDir.xyz * toSun, t, lod + 1.0, false) * toSun * 2.2);
      above = exp(-denseAt(kind, p + vec3f(0.0, 0.8 * toSun, 0.0), t, lod + 1.0, false) * toSun * select(2.4, 3.4, kind == 2u));
    }
    var lit = env.sunLight.rgb * sunAt(p + stray) * (glare * shade * 1.25 + 0.035) + sky * select(0.18 + 0.95 * above, 0.09 + 1.10 * above, kind == 2u);
    if (kind == 2u) {
      let h = max(p.y - t.at.y, 0.0);
      // The fire lights what looks at it: the undersides of the billows. Their backs are dark, and a few metres up it is
      // smoke again, with a last dull red in its folds.
      let toFire = normalize(t.at.xyz - vec3f(0.0, 1.5 * t.a.x, 0.0) - p);
      let under = exp(-denseAt(kind, p + toFire * toSun * 0.85, t, lod + 0.5, false) * toSun * 2.4);
      let near = exp(-h / t.d.w);
      lit += t.d.rgb * mix(vec3f(1.0, 0.62, 0.5), vec3f(1.0), near) * (0.10 + 1.0 * under) * near / t.c.r * 0.25 * job.size.y * (1.0 + 1.5 * job.live[v.i].y);
    } else { lit += lampsAt(p, 2.5) * select(0.10, 0.17, kind == 3u) * (0.4 + 0.6 * shade); }
    let cut = exp(-sigma * ds); let part = through * (1.0 - cut);
    light += part * lit * t.c.rgb;
    mid += s * part; weight += part; if (start == 0.0) { start = s; }
    through *= cut;
    if (through < 0.01) { through = 0.0; break; }
  }
  let cover = 1.0 - through;
  if (cover < 0.003) { discard; }
  mid /= max(weight, 1e-5);
  return Soft(hazed(vec4f(light, cover), px, mid, r.d), vec4f(mid, start, 0.10, 1.0) * cover);
}

/**
 * The rainbow. Every drop sends each colour back at its own angle from the point opposite the sun: 42 degrees for red,
 * two less for violet. Light that turned twice inside the drop comes back at 50 to 53 degrees with the colours reversed.
 * Inside the first bow drops send some light of every colour, between the two bows none.
 */
@fragment fn bow(v: Box) -> Soft {
  let t = things[v.i];
  let corner = vec2i(floor(v.at.xy) * job.size.x); let last = vec2i(view.size.xy) - 1;
  let deep = min(textureLoad(tDepth, min(corner, last), 0), textureLoad(tDepth, min(corner + 1, last), 0));
  let px = v.at.xy * job.size.x;
  let r = rayTo(px, deep, t);
  if (r.near >= r.far || env.sunLight.g < 1e-5) { discard; }
  // Before dark ground the same light would shout: there only a breath of it is left. The sky has no depth.
  let before = select(1.0, 0.07, deep > 0.0);
  let angle = acos(clamp(-dot(r.d, env.sunDir.xyz), -1.0, 1.0)) * 57.29578;
  if (angle > 58.0) { discard; }
  let noise = ign(v.at.xy, u32(env.clock.y));
  let n = 7; let ds = (r.far - r.near) / f32(n);
  var sum = 0.0; var lit = 0.0; var mid = 0.0;
  for (var i = 0; i < n; i++) {
    let s = r.near + (f32(i) + noise) * ds; let p = view.eye.xyz + r.d * s;
    let e = (p - t.at.xyz) / t.a.xyz;
    let k = sq(sat(1.0 - dot(e, e)));
    if (k <= 0.0) { continue; }
    // Showers that drift and fall: the bow is brighter in one than in the next.
    let w = noiseAt(vec3f(p.x * 0.8 - job.wind.x * job.wind.w * 3.0, p.y * 0.34 + job.wind.w * 4.0, p.z * 0.8 - job.wind.y * job.wind.w * 3.0) / 150.0, 1.0);
    let sigma = t.b.x * k * sq(sat(0.62 + w.b * 1.9 + w.r * 0.9)) * 1.5;
    sum += sigma * ds; lit += sigma * ds * sunAt(p); mid += s * sigma * ds;
  }
  if (sum < 1e-4) { discard; }
  mid /= sum;
  let one = exp(-pow((vec3f(angle) - vec3f(41.95, 41.15, 40.25)) / vec3f(0.62, 0.66, 0.74), vec3f(2.0)));
  let two = exp(-pow((vec3f(angle) - vec3f(50.6, 51.7, 53.3)) / vec3f(1.05, 1.1, 1.25), vec3f(2.0)));
  let extra = exp(-pow((vec3f(angle) - vec3f(39.6, 39.05, 38.5)) / vec3f(0.42), vec3f(2.0))) * 0.16;
  let inside = smoothstep(41.6, 39.5, angle) * (0.13 + 0.05 * smoothstep(30.0, 41.0, angle));
  let color = max(one * vec3f(1.0, 0.86, 0.95) + extra, vec3f(0.0)) + two * 0.30 + inside + 0.012;
  let live = job.live[v.i].x;
  let far = 1.0 - exp(-sum);
  let light = env.sunLight.rgb * color * (1.0 - exp(-lit)) * 0.34 * before + skyOn() * 0.16 * far;
  let cover = far * 0.5 * live;
  return Soft(hazed(vec4f(light * live, cover), px, mid, r.d), vec4f(mid, r.near, 0.03, 1.0) * max(cover, 1e-3));
}
`;

/** Lays the half-size picture over the lit scene. Near edges only take what lies in front of them. */
export const FX_OVER = /* wgsl */ `
${FX_HEAD}
${FULLSCREEN}
@group(1) @binding(0) var tSoft: texture_2d<f32>;
@group(1) @binding(1) var tSoftAt: texture_2d<f32>;
@fragment fn over(@builtin(position) at: vec4f) -> Laid {
  let size = vec2i(textureDimensions(tSoft));
  let q = at.xy * 0.5;
  let depth = textureLoad(tDepth, vec2i(at.xy), 0);
  var t = 1e6;
  if (depth > 0.0) { t = distance(worldAt(at.xy, depth), view.eye.xyz); }
  // Nine looks between its pixels, five pixels across: that takes the grain of the walk through it out.
  var c = vec4f(0.0); var lively = 0.0; var sum = 0.0;
  for (var i = 0; i < 9; i++) {
    let o = vec2f(f32(i % 3), f32(i / 3)) * 1.45 - 1.45;
    let w = exp(-dot(o, o) * 0.42); sum += w;
    let k = (q + o) / vec2f(size);
    let a = textureSampleLevel(tSoftAt, sLinear, k, 0.0);
    if (a.a < 1e-4) { continue; }
    let mid = a.x / a.a; let start = a.y / a.a;
    let part = sat((t - start) / max(2.0 * (mid - start), 0.5));
    c += textureSampleLevel(tSoft, sLinear, k, 0.0) * w * part; lively += a.z * w * part;
  }
  c /= sum; lively /= sum;
  if (c.a + luma(c.rgb) < 0.002) { discard; }
  return Laid(c, lively * job.size.w);
}
`;

/**
 * The skin of force over the formation. At rest there is nothing to see. When the light reaches a station or the middle,
 * a ripple of light runs over it from there and shows its shape, most of all at its rim. It adds light and hides nothing:
 * whatever stands in it or behind it keeps its colour. From far away it is too faint to see.
 */
export const DOME = /* wgsl */ `
${FX_HEAD}
${touchWgsl("env")}
${FORMATION_CLOCK}
/** Rings from one place of the skin: height of the wave (x) and how it leans away from that place (y). */
fn ring(away: f32, age: f32, long: f32) -> vec2f {
  let front = away - 21.0 * age;
  let e = exp(-sq(front / long)) * exp(-age * 0.62) * smoothstep(0.0, 0.12, age) / (1.0 + away * 0.012);
  let tail = exp(front / (long * 2.2)) * step(front, 0.0) * exp(-age * 0.9) * 0.4 / (1.0 + away * 0.02);
  return vec2f(cos(front * 1.05), sin(front * 1.05)) * (e + tail);
}
fn skin(p: vec3f, d: vec3f, limit: f32, s: f32, back: f32) -> vec4f {
  let c = F_MID;
  let n0 = normalize(p - c); let now = job.wind.w; let radius = length(p - c);
  var wave = 0.0; var lean = vec3f(0.0);
  for (var k = 0u; k < 8u; k++) {
    let source = normalize(F_STATION[k] + vec3f(0.0, 9.0, 0.0) - c);
    let away = acos(clamp(dot(n0, source), -1.0, 1.0)) * radius;
    let w = ring(away, sinceRing(now, f32(k)), 4.6);
    // One ring alone comes up slowly: at a blow it is a hoop that hangs in the air.
    let soft = smoothstep(0.0, 0.45, sinceRing(now, f32(k)));
    wave += w.x * 1.5 * soft; lean += normalize(n0 - source * dot(n0, source) + 1e-4) * w.y * soft;
  }
  let top = acos(clamp(n0.y, -1.0, 1.0)) * radius;
  // The wave from the crown shows on the flanks only: on top, seen from above, its flat rings made a saucer of it.
  let w = ring(top, sinceHome(now, 1.0), 7.5) * 1.4 * (1.0 - smoothstep(0.15, 0.7, n0.y));
  wave += w.x; lean += normalize(vec3f(n0.x, 0.0, n0.z) + 1e-4) * w.y;
  if (env.touched.y > 0.0) {
    // Touched: its own waves are hushed, one runs out from under the hand, and one from every station the called light comes to.
    var hush = 0.0;
    for (var i = 0; i < i32(env.touched.y); i++) { if (env.tapKind[i] == TAP_ARRAY) { hush = max(hush, hushed(max(now - env.taps[i].w, 0.0))); } }
    wave *= 1.0 - hush; lean *= 1.0 - hush;
    for (var i = 0; i < i32(env.touched.y); i++) {
      let tap = vec4f(env.taps[i].xyz, now - env.taps[i].w);
      if (env.tapKind[i] != TAP_ARRAY || tap.w < 0.0) { continue; }
      let source = normalize(tap.xyz - c); let away = acos(clamp(dot(n0, source), -1.0, 1.0)) * radius;
      let w1 = ring(away, tap.w, 5.6) * 2.7;
      wave += w1.x; lean += normalize(n0 - source * dot(n0, source) + 1e-4) * w1.y;
      for (var k = 0u; k < 8u; k++) {
        let s1 = normalize(F_STATION[k] + vec3f(0.0, 9.0, 0.0) - c);
        let since = calledRing(tap, f32(k)); if (since <= 0.0) { continue; }
        let w2 = ring(acos(clamp(dot(n0, s1), -1.0, 1.0)) * radius, since, 4.6) * 0.8;
        wave += w2.x; lean += normalize(n0 - s1 * dot(n0, s1) + 1e-4) * w2.y;
      }
      let w3 = ring(top, max(calledHome(tap, 1.0), 0.0), 7.5) * 2.8;
      wave += w3.x; lean += normalize(vec3f(n0.x, 0.0, n0.z) + 1e-4) * w3.y;
    }
  }
  // Always a breath of movement in it, like oil on water.
  let slow = noiseAt(p / 70.0 + vec3f(0.0, now * 0.012, 0.0), 0.0);
  let fine = noiseAt(p / 31.0 + vec3f(now * 0.010, -now * 0.018, slow.b * 0.3), 0.0);
  let n = normalize(n0 + lean * 0.16 + vec3f(slow.b, slow.a, fine.b) * 0.10);
  let facing = abs(dot(n, d));
  let rim = pow(1.0 - facing, 2.6);
  let jade = vec3f(0.16, 1.0, 0.72); let gold = vec3f(1.0, 0.70, 0.28);
  // A thin bright line on the head of each wave, a faint glow round it.
  let high = clamp(wave - 0.08, 0.0, 1.5);
  let crest = 2.4 * high * high * high + 0.25 * high * high;
  // Fine threads in the wave, as if the skin were woven.
  let threads = 0.75 + 1.3 * fine.a + 0.9 * slow.b;
  var light = mix(jade, gold, smoothstep(0.5, 1.7, wave)) * crest * threads * (0.30 + 1.5 * rim);
  // A brighter line where the wave runs into the floor.
  light += jade * crest * exp(-max(p.y - c.y, 0.0) / 0.9) * 0.4;
  let ground = smoothstep(c.y - 0.1, c.y + 0.4, p.y);
  // Soft where something stands in it, so that nothing is cut by a line.
  let soft = smoothstep(0.0, 1.5, limit - s);
  return vec4f(light * ground * soft * job.size.y * smoothstep(420.0, 170.0, s), 0.0) * back;
}
@fragment fn dome(v: Box) -> Laid {
  let t = things[v.i];
  let depth = textureLoad(tDepth, vec2i(v.at.xy), 0);
  let r = rayTo(v.at.xy, depth, t);
  let o = view.eye.xyz - t.at.xyz; let b = dot(o, r.d); let disc = b * b - (dot(o, o) - t.a.x * t.a.x);
  if (disc <= 0.0) { discard; }
  let near = -b - sqrt(disc); let far = -b + sqrt(disc);
  var c = vec4f(0.0); let live = job.live[v.i].x;
  if (far > 0.0 && far < r.limit) { let p = view.eye.xyz + r.d * far; if (p.y > t.at.y) { c = hazed(skin(p, r.d, r.limit, far, 0.55), v.at.xy, far, r.d); } }
  if (near > 0.0 && near < r.limit) { let p = view.eye.xyz + r.d * near; if (p.y > t.at.y) { let s = hazed(skin(p, r.d, r.limit, near, 1.0), v.at.xy, near, r.d); c = s + c * (1.0 - s.a); } }
  if (luma(c.rgb) < 0.001) { discard; }
  return Laid(c * live, 0.30 * live * job.size.w * sat(luma(c.rgb) * 6.0));
}
`;
