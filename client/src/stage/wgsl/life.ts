import { KINDS, MAX_SOURCES } from "../passes/life/tables";
import { SUN_LOOKUP } from "./air/reach";
import { SENT, SENT_WGSL } from "../scene/sent";
import { FORMATION_CLOCK } from "./fx";
import { SCREEN_HEAD, SKY_LOOKUP } from "./light";
import { STARTLES } from "../passes/life/wakes";
import { breathWgsl } from "./breath";
import { touchWgsl } from "./touch";
import { AFLOAT_S, DIP_S, FALL_S, FLURRY_FLOATS_S, FLURRY_GROUND, GROUND, HERO, PONDS, WATER_EVENTS } from "./water-events";
import { WIND } from "./wind";

/** What Life writes once a frame. */
export const LIFE_JOB_FLOATS = 12 + MAX_SOURCES * 4 + 8 + STARTLES * 4 + SENT * 8;
/** Where the pointer's part of it begins. */
export const JOB = { click: 12 + MAX_SOURCES * 4, hands: 16 + MAX_SOURCES * 4, startles: 20 + MAX_SOURCES * 4, sent: 20 + MAX_SOURCES * 4 + STARTLES * 4 };
const vec3 = (v: readonly number[]) => `vec3f(${v.join(", ")})`;

/** `touched`: false for the make that is drawn while nobody touches anything. Then the compiler leaves out all that would answer. */
const head = (touched: boolean) => /* wgsl */ `
${SCREEN_HEAD}
${SKY_LOOKUP}
${SUN_LOOKUP}
${WIND}
${WATER_EVENTS}
${touchWgsl("env")}
${breathWgsl("env")}
struct Thing { at: vec3f, source: u32, r: vec4f }
/** at: middle, kind. size: half extents, start. look: smallest, largest, lift, floor. pace: speed, life, heading, seed. tint: colour. sort: what it is (LOOKS), its part of the wind, metres before the moon (0: round at). */
struct Source { at: vec4f, size: vec4f, look: vec4f, pace: vec4f, tint: vec4f, sort: vec4f }
struct Point { at: vec3f, tone: f32, n: vec3f, limb: f32 }
struct Lamp { pos: vec3f, reach: f32, color: vec3f, size: f32 }
struct Job {
  /** picture size in pixels, pictures put together for each thing, seconds the shutter stays open */
  size: vec2f, subs: f32, shutter: f32,
  /** seconds, share of the camera's last step that blurs, metres the wind has blown since the clock began (x, z) */
  clock: vec4f,
  /** where the wind goes (x, z), metres a second */
  wind: vec4f,
  /** per source: how many show, how strongly, seconds since the last even and the last odd tap it answers (1e3: none) */
  live: array<vec4f, ${MAX_SOURCES}>,
  /** the last click on water: x, z, second, how hard */
  click: vec4f,
  /** spare, how many startles, 1 while things may move */
  hands: vec4f,
  startles: array<vec4f, ${STARTLES}>,
  /** the lanterns the visitor has sent up, two rows each (scene/sent.ts) */
  sent: array<vec4f, ${SENT * 2}>,
}
@group(0) @binding(2) var tDepth: texture_depth_2d;
@group(0) @binding(3) var tShadow: texture_depth_2d_array;
@group(0) @binding(4) var sShadow: sampler_comparison;
@group(0) @binding(5) var tReach: texture_2d<f32>;
@group(0) @binding(6) var tSky: texture_2d<f32>;
@group(0) @binding(7) var sLinear: sampler;
@group(0) @binding(8) var<uniform> job: Job;
@group(0) @binding(9) var<storage, read> things: array<Thing>;
@group(0) @binding(10) var<storage, read> sources: array<Source>;
@group(0) @binding(11) var<storage, read> points: array<Point>;
@group(0) @binding(12) var<storage, read> lamps: array<Lamp>;
/** The mist grid added up from the lens outwards (passes/air.ts): light, and what gets through. */
@group(0) @binding(13) var tMist: texture_3d<f32>;
/** The pointer's breath (wgsl/breath.ts): how far what floats is carried off. */
@group(0) @binding(14) var tBreath: texture_2d<f32>;
const UP = vec3f(0.0, 1.0, 0.0);
const OUT = vec4f(2.0, 2.0, 0.5, 1.0);
${Object.entries(KINDS).map(([name, k]) => `const ${name.toUpperCase()} = ${k.code}u;`).join("\n")}

/** Any number of further random values from one. */
fn more(x: f32, i: f32) -> f32 { return fract(sin(x * 127.1 + i * 311.7) * 43758.5453); }
/** Metres the gusts have carried the air by now, along the wind and across it. The same for everything in it. */
fn gusts(t: f32) -> vec2f {
  return vec2f(1.25 * sin(t * 0.43) + 0.55 * sin(t * 1.13 + 1.7), 0.7 * sin(t * 0.31 + 0.6) + 0.4 * sin(t * 0.87 + 2.1));
}
/** How far the wind has carried the air by t: added up step by step, so a change of wind moves nothing by a jump. */
fn blown(t: f32) -> vec3f { let g = job.clock.zw + job.wind.xy * job.wind.z * (t - job.clock.x); return vec3f(g.x, 0.0, g.y); }
fn windward(g: vec2f) -> vec3f { return vec3f(job.wind.x * g.x - job.wind.y * g.y, 0.0, job.wind.y * g.x + job.wind.x * g.y); }
/** Which event of its stream thing slot of many shows: the newest of its own that has begun, lead seconds before it touches. */
fn eventFor(i: u32, slot: i32, many: i32, t: f32, lead: f32) -> i32 {
  let s = W_STREAMS[i];
  let top = i32(floor((t + lead) / s.period - s.phase)) + 1;
  var n = top - (((top - slot) % many) + many) % many;
  if (t < wEvent(i, n).t - lead) { n -= many; }
  return n;
}
/** How much harder or softer the one wind blows at p than its mean (wgsl/wind.ts). */
fn gustOn(p: vec3f, t: f32) -> f32 { return gustAt(p.xz, t, job.wind.xy) - 0.9; }
fn touched() -> bool { return ${touched ? "env.touched.x + env.touched.y > 0.0" : "false"}; }
/** By the pointer alone, metres. */
fn handDrift(p: vec3f) -> vec3f {
  if (env.touched.x <= 0.0) { return vec3f(0.0); }
  let on = handOn(p, env.handMap);
  return handWay(textureSampleLevel(tBreath, sLinear, on.xy, 0.0).xy) * on.z;
}
/** And by the waves of taps. */
fn touchDrift(p: vec3f, t: f32) -> vec3f { return handDrift(p) + waveDrift(p, t); }
/** What floats gives way to the visitor's hand and to the waves of his taps (wgsl/touch.ts). Asked once for each corner and kept. */
var<private> given: vec4f;
fn giveWay(p: vec3f, t: f32) -> vec3f {
  if (!touched()) { return vec3f(0.0); }
  if (given.w == 0.0) { given = vec4f(touchDrift(p, t), 1.0); }
  return given.xyz;
}
/** The nth tap of a kind that is not over yet: where, and its second. Far in the future where there is none. */
fn tapNth(kind: f32, nth: i32) -> vec4f {
  var n = 0;
  for (var i = 0; i < i32(env.touched.y); i++) {
    if (env.tapKind[i] != kind) { continue; }
    if (n == nth) { return env.taps[i]; }
    n++;
  }
  return vec4f(0.0, 0.0, 0.0, 1e9);
}
/** What a tap sets free comes from the same place each time, but no two times alike: a number for thing i of that tap. */
fn tapSeed(i: i32, second: f32) -> i32 { return i + 1000 * (i32(floor(second * 8.0)) % 65536); }
/** Small eddies: no two things in the air go quite the same way. */
fn eddy(p: vec3f, t: f32) -> vec3f {
  return vec3f(sin(p.z * 0.55 + t * 0.83) + 0.5 * sin(p.y * 1.3 - t * 1.31), 0.7 * sin(p.x * 0.47 + p.z * 0.31 + t * 0.71), sin(p.x * 0.61 - t * 0.77) + 0.5 * sin(p.y * 1.1 + t * 1.13));
}

/** How far p stands clear of whatever keeps the sun from it, 0 to 1: near things by the shadow maps, peaks and cloud by the wide map. */
fn sunAt(p: vec3f) -> f32 {
  if (env.sunLight.g < 1e-5) { return 0.0; }
  let z = distance(p, view.eye.xyz);
  var near = 1.0;
  for (var c = 0u; c < 4u; c++) {
    if (z * 1.12 > env.shadowInfo[c].w) { continue; }
    let q = env.shadowMatrix[c] * vec4f(p, 1.0);
    let uv = q.xy * vec2f(0.5, -0.5) + 0.5;
    if (any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { continue; }
    near = sunTap(tShadow, sShadow, uv, c, q.z + 0.12 / env.shadowInfo[c].y, env.counts);
    break;
  }
  let far = sunReach(tReach, sLinear, p);
  return near * far.y * select(1.0, far.x, z > 260.0);
}
/** Light of the nearest lanterns and fires on something at p. */
fn lampsAt(p: vec3f) -> vec3f {
  var sum = vec3f(0.0);
  for (var i = 0u; i < min(u32(env.counts.x), 14u); i++) {
    let o = lamps[i].pos - p; let d2 = dot(o, o); let r2 = sq(lamps[i].reach);
    if (d2 < r2) { sum += lamps[i].color * sq(sat(1.0 - sq(d2 / r2))) / max(d2, sq(lamps[i].size)); }
  }
  return sum * 0.45;
}
/** The sky's light on something in the open: paler than the clear sky itself, for much of what it sees is cloud. */
fn skyOn() -> vec3f { return mix(vec3f(luma(env.skyLight.rgb)), env.skyLight.rgb, 0.5) * vec3f(1.05, 1.0, 0.95); }
fn lobe(c: f32, g: f32) -> f32 { let k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (4.0 * PI * k * sqrt(k)); }
/** The air between the lens and p: light it adds, and what gets through. The same haze as on the rock beside it. */
fn airTo(p: vec3f) -> vec4f {
  let c = view.stillViewProj * vec4f(p, 1.0); let z = max(c.w, 0.1);
  // As mistAt in wgsl/air/march.ts: slices from 0.5 m on, each a fixed part deeper than the last, 18000 times in all.
  let k = log(max(z, 0.5) / 0.5) / log(18000.0) - 0.5 / f32(textureDimensions(tMist).z);
  let v = textureSampleLevel(tMist, sLinear, vec3f(c.xy / z * vec2f(0.5, -0.5) + 0.5, k), 0.0);
  return mix(vec4f(0.0, 0.0, 0.0, 1.0), v, sat(z / 0.5));
}
/** What is much brighter than the rest of the picture shows neither its colour nor a smooth edge: the tone curve cuts both. */
fn tamed(c: vec3f) -> vec3f { return c / (1.0 + 0.7 * max(luma(c) - 0.6, 0.0)); }

/**
 * A thing is drawn a few times, each at its own moment while the shutter is open and its own place within the pixel,
 * and the pictures are added up. So its edges are smooth and its movement blurs, with no help from the smoothing over
 * time, which would smear it.
 */
struct Take { thing: Thing, source: Source, kind: u32, t: f32, back: f32, shift: vec2f, part: f32, show: f32 }
fn takeAt(i: u32, subs: u32) -> Take {
  let k = i % subs;
  let one = things[i / subs];
  let s = sources[one.source];
  let live = job.live[one.source];
  let turned = f32(reverseBits(k) >> 28u) / 16.0 + 0.03125;
  let when = fract((f32(k) + 0.5) * 0.61803);
  let across = (f32(k) + 0.5) / f32(subs);
  return Take(one, s, u32(s.at.w), job.clock.x - when * job.shutter, when * job.clock.y, vec2f(across, turned) - 0.5, 1.0 / f32(subs), live.y * sat(live.x - one.r.w));
}
fn onFilm(p: vec3f, k: Take) -> vec4f {
  let now = view.stillViewProj * vec4f(p, 1.0);
  var c = mix(now, view.prevViewProj * vec4f(p, 1.0), k.back);
  c = vec4f(c.xy + k.shift * 2.0 / job.size * c.w, c.zw);
  return c;
}
/** The part of the camera's step that may blur something at p. Smeared further than this, its few pictures would stand apart like a comb. */
fn smear(p: vec3f, most: f32) -> f32 {
  let a = view.stillViewProj * vec4f(p, 1.0); let b = view.prevViewProj * vec4f(p, 1.0);
  let far = length(a.xy / max(a.w, 0.1) - b.xy / max(b.w, 0.1)) * 0.5 * job.size.y * job.clock.y;
  return min(1.0, most * job.size.y / 1080.0 / max(far, 1e-3));
}
/** Outside the picture by more than r metres. */
fn unseen(p: vec3f, r: f32) -> bool {
  let c = view.stillViewProj * vec4f(p, 1.0);
  return c.w < 0.15 - r || abs(c.x) > c.w + r * view.proj.x * 1.2 || abs(c.y) > c.w + r * view.proj.y * 1.2;
}
/** Pixels one metre takes up at p. */
fn pixels(p: vec3f) -> f32 { return 0.5 * job.size.y * view.proj.y / max(dot(p - view.eye.xyz, view.forward.xyz), 0.1); }
/** How far a drawn point stands clear of the scene behind it: 0 inside it, 1 at \`soft\` metres before it. */
fn clear(at: vec4f, z: f32, soft: f32, slack: f32) -> f32 {
  let px = floor(at.xy / job.size * view.size.xy + view.jitter.xy * vec2f(0.5, -0.5) * view.size.xy);
  let d = textureLoad(tDepth, clamp(vec2i(px), vec2i(0), vec2i(view.size.xy) - 1), 0);
  if (d <= 0.0) { return 1.0; }
  return sat((view.forward.w / d - z + slack) / soft);
}
`;

const HEAD = head(true);

const SOLID = /* wgsl */ `
struct Solid {
  @builtin(position) at: vec4f,
  @location(0) n: vec3f,
  /** colour, and how much of the light on its back comes through */
  @location(1) color: vec4f,
  @location(2) toEye: vec3f,
  @location(3) @interpolate(flat) sun: vec3f,
  /** light of the sky and the lanterns, and how smooth it is */
  @location(4) @interpolate(flat) sky: vec4f,
  @location(5) @interpolate(flat) air: vec4f,
  /** how much of it is there; softness and slack against the scene, metres; how much darker its underside is */
  @location(6) @interpolate(flat) edge: vec4f,
}
fn none() -> Solid { return Solid(OUT, UP, vec4f(0.0), UP, vec3f(0.0), vec4f(0.0), vec4f(0.0), vec4f(0.0)); }
@fragment fn solid(v: Solid) -> @location(0) vec4f {
  let there = v.edge.x * clear(v.at, 1.0 / v.at.w, v.edge.y, v.edge.z);
  if (there <= 0.0) { discard; }
  let e = normalize(v.toEye);
  var n = normalize(v.n); var own = v.color.rgb;
  if (dot(n, e) < 0.0) { n = -n; own *= 1.0 - v.edge.w * vec3f(0.85, 1.0, 1.0); }
  let l = env.sunDir.xyz;
  let nl = dot(n, l);
  let through = v.color.a;
  // The side we see lit, or the light that comes through from the other one, more coloured by the way.
  var light = own * v.sun * sat(nl) * (1.0 - 0.45 * through) / PI;
  light += own * mix(vec3f(1.0), own, 0.7) * v.sun * sat(-nl) * through * (0.75 + 1.6 * pow(sat(dot(-e, l)), 5.0)) / PI;
  // Smooth skin catches the sun for a moment as it turns.
  let h = normalize(e + l);
  light += v.sun * sat(nl) * v.sky.a * (0.04 + 0.4 * pow(1.0 - sat(dot(e, h)), 5.0)) * pow(sat(dot(n, h)), 28.0) * 1.2;
  // The sky above, and the sunlit cloud and stone below.
  light += own * (v.sky.rgb * (0.58 + 0.42 * n.y) + v.sun * (0.04 + 0.7 * max(l.y, 0.0)) * (0.55 - 0.45 * n.y)) / PI;
  return vec4f(tamed(light) * v.air.a + v.air.rgb, 1.0) * there;
}
`;

/** Petals in the air, on the ground and on the water. By far the most of the living things, so they have a make of their own for when nobody touches anything. */
export const petals = (touched: boolean) => /* wgsl */ `
${head(touched)}
${SOLID}
/** By LOOKS in passes/life/tables.ts: how fast it tumbles beside a petal, how much light comes through it. */
const TEMPO = array<f32, 7>(1.0, 0.7, 0.85, 0.95, 1.2, 0.5, 0.9);
const THIN = array<f32, 7>(0.62, 0.66, 0.5, 0.4, 0.4, 0.5, 0.1);
/** Turned about the way it tumbles. Columns: across, along, off its face. */
fn tumble(t0: f32, r: vec4f, sort: u32) -> mat3x3f {
  let t = t0 * TEMPO[sort];
  let az = r.y * 6.2832 + 0.5 * sin(t * 0.41 + r.x * 17.0);
  let axis = normalize(vec3f(cos(az), 0.35 * sin(t * 0.73 + r.y * 31.0), sin(az)));
  let pace = mix(2.1, 6.2, more(r.y, 1.0));
  // Some spin round and round, others rock from side to side.
  let spin = t * pace + r.x * 61.0 + 0.8 * sin(t * 1.7 + r.y * 23.0);
  let rock = 1.25 * sin(t * pace * 0.8 + r.x * 61.0) + 0.5 * sin(t * 0.9 + r.y * 9.0);
  let a = select(spin, rock, more(r.y, 2.0) > 0.55);
  let h = normalize(cross(axis, UP)); let u = cross(h, axis);
  let e = h * cos(a) + u * sin(a);
  let n = cross(axis, e);
  let q = r.y * 17.0;
  return mat3x3f(axis * cos(q) + e * sin(q), e * cos(q) - axis * sin(q), n);
}
/** lies: 0 in the air or under the water, 1 lying on it or breaking it. */
struct Flight { p: vec3f, show: f32, turn: mat3x3f, lies: f32 }
/** The long bow of a petal from where it let go to where it touches, u from 0 to 1: it sideslips, and a gust holds it up in the middle. h: four throws of its own. */
fn glide(start: vec3f, down: vec3f, u: f32, long: f32, hang: f32, h: vec4f) -> vec3f {
  let way = vec3f(job.wind.x, 0.0, job.wind.y); let side = vec3f(-way.z, 0.0, way.x);
  let free = 4.0 * u * (1.0 - u);
  var p = mix(start, down, 1.0 - pow(1.0 - u, 1.25));
  // It falls all the way, ever a little faster than it began.
  p.y = down.y + (start.y - down.y) * (1.0 - u) * (1.0 + 0.65 * u) + hang * sq(sin(PI * u)) * h.w;
  let beat = u * long;
  p += way * free * (1.0 + 2.5 * h.z) + side * free * (0.75 * sin(beat * 1.5 + h.y * 30.0) + 0.22 * sin(beat * 3.7 + h.z * 40.0));
  p.y += 0.17 * sin(beat * 3.0 + h.w * 20.0) * free * (1.0 - u);
  return p;
}
/** As it tumbles, and flat by the time it touches (flat0 1). */
fn settling(t: f32, r: vec4f, flat0: f32) -> mat3x3f {
  let spin = tumble(t, r, 0u);
  var face = spin[2]; face *= select(-1.0, 1.0, face.y >= 0.0);
  let m = normalize(mix(face, UP, flat0));
  let x = normalize(cross(spin[1], m) + vec3f(1e-4, 0.0, 0.0));
  return mat3x3f(x, cross(m, x), m);
}
/** Flat on the water, turned by yaw. */
fn lying(yaw: f32, n: vec3f) -> mat3x3f { let x = normalize(cross(vec3f(sin(yaw), 0.0, cos(yaw)), n)); return mat3x3f(x, cross(n, x), n); }
const W_FROM = array<vec4f, ${PONDS.length}>(${PONDS.map((p) => (p.from ? `vec4f(${vec3(p.from.at)}, 1.0)` : "vec4f(0.0)")).join(", ")});
const W_SPREAD = array<vec3f, ${PONDS.length}>(${PONDS.map((p) => vec3(p.from?.spread ?? [2.5, 1.0, 2.5])).join(", ")});
/**
 * A petal that rings the water: it lets go, rides the wind out in a long bow, sideslipping and tumbling, settles flat
 * exactly where and when its ring begins, and then drifts until it fades.
 */
fn fallAt(k: Take, t: f32) -> Flight {
  let i = u32(k.source.size.w); let s = W_STREAMS[i];
  let slot = i32(k.thing.r.w); let many = i32(k.source.look.z);
  // The longest flight decides how early the next event of a slot takes over.
  var n = eventFor(i, slot, many, t, ${FALL_S.toFixed(1)});
  let e = wEvent(i, n);
  let h = vec4f(wChance(i, n, 8u), wChance(i, n, 9u), wChance(i, n, 10u), wChance(i, n, 11u));
  let long = ${FALL_S.toFixed(1)} - 3.5 * h.x;
  let age = t - e.t;
  let pond = W_PONDS[s.pond];
  let down = vec3f(e.at.x, pond.y + 0.008, e.at.y);
  let way = vec3f(job.wind.x, 0.0, job.wind.y); let side = vec3f(-way.z, 0.0, way.x);
  var p: vec3f; var turn: mat3x3f; var show = k.show; var lies = 1.0;
  let r = vec4f(h.y, h.z, h.w, 0.0);
  if (age < 0.0) {
    let u = sat(1.0 + age / long);
    var start = W_FROM[s.pond].xyz;
    if (W_FROM[s.pond].w < 0.5) { start = down - way * 5.0 + UP * 6.5; }
    start += (vec3f(h.y, h.z, h.w) * 2.0 - 1.0) * W_SPREAD[s.pond];
    p = glide(start, down, u, long, W_FROM[s.pond].w * 1.6, h);
    let flat0 = smoothstep(-0.8, -0.02, age);
    turn = settling(t, r, flat0);
    show *= smoothstep(0.0, 0.07, u);
    lies = flat0;
    p += giveWay(p, t) * (1.0 - flat0);
  } else {
    p = down + way * 0.06 * age * (0.5 + h.y) + side * 0.25 * sin(age * 0.16 + h.z * 6.0) * smoothstep(0.0, 5.0, age);
    // Its own ring lifts it once or twice.
    p.y += 0.02 * exp(-age * 1.6) * sin(age * 10.0);
    turn = lying(h.w * 6.2832 + 0.6 * sin(age * 0.13 + h.y * 9.0) + 0.9 * (h.x - 0.5) * (1.0 - exp(-age * 0.3)) * 3.0, normalize(vec3f((h.y - 0.5) * 0.08, 1.0, (h.z - 0.5) * 0.08)));
    let gone = 28.0 + 10.0 * h.x;
    show *= 1.0 - smoothstep(gone, ${(AFLOAT_S - 38).toFixed(1)} + gone, age);
    let q = (p.xz - pond.xz) / W_HALF[s.pond];
    show *= 1.0 - smoothstep(0.93, 1.02, length(q));
  }
  return Flight(p, show, turn, lies);
}
/**
 * The flurry of a shaken tree: petal i of a tap lets go within a second and a half of it, the crown bursts open and the petals
 * sail off. Nearly one in three comes down on the pond, exactly where and when its ring begins (flurryAt in wgsl/water-events.ts).
 */
fn flurryAt(k: Take, t: f32) -> Flight {
  let many = i32(k.source.look.z); let i = i32(k.thing.r.w);
  let tap = tapNth(TAP_BLOSSOM, i / many); let age = t - tap.w; let n = tapSeed(i % many, tap.w);
  let e = wFlurry(n); let h = vec4f(wChance(40u, n, 8u), wChance(40u, n, 9u), wChance(40u, n, 10u), wChance(40u, n, 11u));
  let r = vec4f(h.y, h.z, h.w, 0.0);
  if (age <= e.w) { return Flight(vec3f(0.0), 0.0, mat3x3f(), 0.0); }
  let wet = e.y < W_FLURRY_WET;
  let at = wFlurryAt(n); let down = vec3f(at.x, select(${FLURRY_GROUND.toFixed(1)}, W_PONDS[0].y + 0.008, wet), at.y);
  var p: vec3f; var turn: mat3x3f; var show = k.show; var lies = 1.0;
  let since = age - e.z;
  if (since < 0.0) {
    let long = e.z - e.w; let u = (age - e.w) / long;
    // From all over the crown, and first straight out of it and up.
    let a = h.x * 6.2832; let d = sqrt(mix(0.15, 1.0, h.y));
    let start = W_FROM[0].xyz + vec3f(cos(a) * d * 7.0, (h.z * 2.0 - 0.8) * 2.2 * sqrt(1.0 - 0.7 * d * d), sin(a) * d * 7.0);
    p = glide(start, down, u, long, 4.5, h);
    let gone = age - e.w;
    p += vec3f(cos(a), 0.45, sin(a)) * (1.8 + 3.0 * h.w) * (1.0 - exp(-2.0 * gone)) * (1.0 - smoothstep(0.3, 1.0, u));
    lies = select(0.0, smoothstep(-0.8, -0.02, since), wet);
    turn = settling(t * 1.25, r, lies);
    // Those for the ground are gone before they reach it: it is rough there, and half buried they would be a row of sparks.
    show *= smoothstep(0.0, 0.18, gone) * select(1.0 - smoothstep(-1.6, -0.6, since), 1.0, wet);
  } else {
    if (!wet) { return Flight(vec3f(0.0), 0.0, mat3x3f(), 0.0); }
    p = down + vec3f(job.wind.x, 0.0, job.wind.y) * 0.08 * since;
    p.y += 0.02 * exp(-since * 1.6) * sin(since * 10.0);
    turn = lying(h.w * 6.2832 + 0.5 * (h.x - 0.5) * (1.0 - exp(-since * 0.5)), normalize(vec3f((h.y - 0.5) * 0.08, 1.0, (h.z - 0.5) * 0.08)));
    show *= 1.0 - smoothstep(0.55, 1.0, since / ${FLURRY_FLOATS_S.toFixed(1)});
  }
  return Flight(p, show, turn, lies);
}
/** Loose stuff that the wave of a tap whirls over a floor: at is the floor's middle, size.x how far it reaches, size.y how far things fly, size.w which tap. */
fn burstAt(k: Take, t: f32) -> Flight {
  let s = k.source; let many = i32(s.look.z); let i = i32(k.thing.r.w);
  let tap = tapNth(s.size.w, i / many); let n = tapSeed(i % many, tap.w);
  let h = vec4f(wChance(41u, n, 0u), wChance(41u, n, 1u), wChance(41u, n, 2u), wChance(41u, n, 3u)); let j = wChance(41u, n, 4u);
  let from0 = 1.5 + 0.55 * s.size.x * h.y; let age = t - tap.w - from0 / TAP_WAVE[u32(s.size.w)].x - 0.2 * h.z;
  let long = 1.5 + 1.9 * h.w; let u = age / long;
  if (age <= 0.0 || u >= 1.0) { return Flight(vec3f(0.0), 0.0, mat3x3f(), 0.0); }
  let a = h.x * 6.2832 + 0.22 * sin(age * 2.3 + h.z * 9.0) * u; let far = from0 + s.size.y * mix(0.35, 1.0, j) * (1.0 - exp(-1.5 * age));
  // Once high, then a low hop.
  let high = mix(0.35, 3.2, j * h.w); let q = u * 1.45;
  let up = select(0.30 * high * 4.0 * (q - 1.0) * (1.45 - q) * 4.0, high * 4.0 * q * (1.0 - q), q < 1.0);
  let p = vec3f(tap.x + cos(a) * far, s.at.y + 0.08 + max(up, 0.0), tap.z + sin(a) * far);
  let off = distance(p.xz, s.at.xz) / s.size.x;
  let show = k.show * smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.72, 1.0, u)) * (1.0 - smoothstep(0.95, 1.05, off));
  return Flight(p, show, tumble(t * 1.8, vec4f(h.y, h.z, h.w, 0.0), u32(s.sort.x)), 0.0);
}
/** A koi that comes up: from the deep along a slow line, its back through the surface at the event, and down again. */
fn riserAt(k: Take, t: f32) -> Flight {
  let i = u32(k.source.size.w);
  let n = eventFor(i, i32(k.thing.r.w), i32(k.source.look.z), t, 4.0);
  let e = wEvent(i, n); let age = t - e.t;
  let a = wChance(i, n, 7u) * 6.2832 + 0.16 * age;
  let ahead = vec3f(sin(a), 0.0, cos(a));
  let p = vec3f(e.at.x, W_PONDS[W_STREAMS[i].pond].y + 0.015, e.at.y) + ahead * 0.38 * age;
  let up = exp(-sq(age / 0.9));
  return Flight(p, k.show * (1.0 - smoothstep(2.2, 3.9, abs(age))), mat3x3f(cross(ahead, UP), ahead, UP), up);
}
/** What the pointer does to a koi whose own way has it at p: a click calls the near ones over, a quick hand sends them off. */
fn koiMoved(p: vec3f, r: vec4f, t: f32) -> vec2f {
  var o = vec2f(0.0);
  let age = t - job.click.z;
  if (job.click.w > 0.0 && age > 0.0 && age < 12.0) {
    let to = job.click.xy + vec2f(cos(r.y * 6.2832), sin(r.y * 6.2832)) * (0.4 + 0.9 * r.z) - p.xz;
    o = to * 0.92 * smoothstep(0.3, 3.5, age - r.x) * (1.0 - smoothstep(6.5, 11.0, age)) * smoothstep(16.0, 7.0, length(to));
  }
  var shy = vec2f(0.0);
  for (var i = 0u; i < u32(job.hands.y); i++) {
    let s = job.startles[i]; let since = t - s.w;
    if (since <= 0.0 || since >= 4.0) { continue; }
    let gap = p.xz + o - s.xy; let d = length(gap);
    shy += gap / max(d, 0.1) * 2.4 * s.z * exp(-d / 2.5) * smoothstep(0.0, 0.5, since) * (1.0 - smoothstep(1.2, 4.0, since));
  }
  return o + shy * min(1.0, 3.0 / max(length(shy), 0.001));
}
/**
 * The gust on this thing, asked once for each corner and kept: a thing is placed twice (where it is, and where its
 * picture of the shutter has it), and the wind's noise is the dearest sum in here.
 */
var<private> held: vec2f;
/** Where a petal is at t, how much of it is there, and how it lies. */
fn flightAt(k: Take, t: f32) -> Flight {
  let r = k.thing.r; let s = k.source; let sort = u32(s.sort.x); let carry = s.sort.y;
  var show = k.show; var p: vec3f; var turn: mat3x3f;
  if (k.kind == FALLS) { return fallAt(k, t); }
  if (k.kind == RISER) { return riserAt(k, t); }
  if (touched() && k.kind == FLURRY) { return flurryAt(k, t); }
  if (touched() && k.kind == BURST) { return burstAt(k, t); }
  var lies = select(0.0, 1.0, k.kind == FALLEN || k.kind == FLOATING);
  if (k.kind == PETALS) {
    let life = s.pace.y;
    let age = fract(t / life + r.x) * life;
    let round = floor(t / life + r.x);
    let own = mix(0.72, 1.2, more(r.y, 3.0));
    p = s.at.xyz + k.thing.at * s.size.xyz + (vec3f(more(r.z, round), 0.0, more(r.z, round + 0.5)) - 0.5) * s.size.x * 0.4;
    // The gust that reaches it where it is by now, against the one it let go in: its pace changes, it never jumps.
    if (held.y == 0.0) { held = vec2f(gustOn(p + windward(vec2f(job.wind.z * age * own * carry, 0.0)), t) - gustOn(p, t - age), 1.0); }
    let surge = held.x;
    let along = vec2f(job.wind.z * (age * own + 0.75 * surge * smoothstep(0.0, 1.5, age)), (gusts(t).y - gusts(t - age).y) * smoothstep(0.0, 1.5, age));
    p += windward(along * carry);
    // It needs a moment to reach its pace; a rising wind over the edge may carry it first.
    p.y -= s.pace.x * mix(0.8, 1.25, more(r.y, 4.0)) * (age - 0.7 * (1.0 - exp(-age / 0.7)));
    p.y += s.look.z * mix(0.2, 1.3, r.z) * sq(sin(PI * sat(age / life) * 0.92));
    p += eddy(p + r.y * 9.0, t) * 0.32 * min(age, 1.0);
    p += giveWay(p, t);
    show *= smoothstep(0.0, 0.5, age) * smoothstep(0.0, 1.2, life - age) * smoothstep(s.look.w, s.look.w + 0.35, p.y);
    turn = tumble(t, r, sort);
    p += turn[1] * 0.05;
  } else if (k.kind == DRIFT) {
    let reach = s.size.xyz;
    let mid = view.eye.xyz + view.forward.xyz * reach.z * 0.9;
    // One endless field of petals moving with the wind; the box around the lens shows the part it is in.
    let sink = s.pace.x * mix(0.7, 1.3, r.z);
    var q = k.thing.at * reach + blown(t) * carry - UP * sink * t - mid;
    q = (fract(q / (2.0 * reach) + 0.5) - 0.5) * 2.0 * reach;
    p = mid + q;
    if (held.y == 0.0) { held = vec2f(gustOn(p, t), 1.0); }
    p += windward(vec2f(job.wind.z * 0.8 * held.x, gusts(t).y) * carry);
    p += eddy(p + r.y * 5.0, t) * 0.3 + giveWay(p, t);
    turn = tumble(t, r, sort);
    let e = abs(q) / reach;
    show *= 1.0 - smoothstep(0.82, 0.98, max(e.x, max(e.y, e.z)));
  } else if (k.kind == KOI) {
    // Each keeps to its own oval and takes its time; now and then it hangs still.
    let pace = s.pace.x * mix(0.7, 1.3, r.y);
    let round = mix(0.35, 0.8, r.z); let hand = select(-1.0, 1.0, r.x > 0.4);
    let a = r.x * 40.0 + hand * (t * pace + 1.3 * sin(t * pace * 0.9 + r.y * 20.0)) / (round * 0.5 * (s.size.x + s.size.z));
    let mid = s.at.xyz + k.thing.at * s.size.xyz * vec3f(0.3, 0.0, 0.3);
    p = mid + vec3f(cos(a) * s.size.x, 0.0, sin(a) * s.size.z) * round;
    var ahead = normalize(vec3f(-sin(a) * s.size.x, 0.0, cos(a) * s.size.z)) * hand;
    // It heads where it is being drawn or driven.
    let off = koiMoved(p, r, t); let next = koiMoved(p, r, t + 0.25) - off;
    ahead = normalize(ahead * 0.12 + vec3f(next.x, 0.0, next.y));
    p += vec3f(off.x, 0.0, off.y);
    turn = mat3x3f(cross(ahead, UP), ahead, UP);
  } else {
    p = s.at.xyz + k.thing.at; let home = p;
    var yaw = r.y * 6.2832;
    // A passing gust lifts some of what lies loose into small whirls, round and up, and lets it settle where it lay.
    var aloft = 0.0; var spin = 0.0;
    if (carry > 0.0 && job.hands.z > 0.0 && k.kind == FALLEN) {
      let cell = floor(p.xz / 5.0); let mid = (cell + 0.5) * 5.0; let near = length(p.xz - mid);
      if (held.y == 0.0) {
        let lifts = (1.0 - smoothstep(1.7, 2.8, near)) * step(0.4, hash12(cell)) * sat(carry);
        held = vec2f(select(0.0, lifts * smoothstep(0.95, 1.4, gustAt(mid, t, job.wind.xy)), lifts > 0.0), 1.0);
      }
      aloft = held.x;
      spin = t * (2.4 + r.y) + r.x * 6.2832;
      if (aloft > 0.0) {
        let round = mid + vec2f(cos(spin), sin(spin)) * (0.3 + 0.45 * near) + job.wind.xy * 0.8;
        let q = mix(p.xz, round, aloft);
        p = vec3f(q.x, p.y + aloft * aloft * (0.15 + 2.2 * r.z * r.z + 0.25 * sin(spin * 0.7)), q.y);
        yaw += aloft * 4.0 * sin(spin * 0.5);
        lies = 1.0 - aloft;
      }
    }
    let float = k.kind == FLOATING;
    if (float && touched()) { let q = touchDrift(home, t) * 0.35; p += vec3f(q.x, 0.0, q.z); }
    if (!float && touched()) {
      // A hand's breath: it hops up and drops where it lay, some higher than others, some hardly at all.
      let by = handDrift(home) * mix(0.4, 1.2, r.x); let hop = min(length(by) * 1.1, 1.0);
      p += vec3f(by.x, 0.0, by.z) * 0.5 + UP * hop * hop * mix(0.10, 0.75, r.z * r.x);
      yaw += 5.0 * hop * (r.x - 0.5); spin += 6.0 * hop; aloft = max(aloft, hop); lies = min(lies, 1.0 - hop);
      for (var i = i32(env.touched.x); i < touchCount(); i++) {
        let v = touchAt(i, home, t); let hard = length(v.xyz);
        if (v.w <= 0.0 || hard < 0.4) { continue; }
        var up = 0.0;
        if (hard < 2.4) {
          // The last of a wave does no more than a hand.
          let u = sat(v.w / mix(0.7, 1.6, r.z)); let e = u * u * (3.0 - 2.0 * u); up = 4.0 * u * (1.0 - u) * sat(hard / 4.0);
          p += v.xyz * vec3f(0.09, 0.0, 0.09) * up + UP * up * mix(0.08, 0.6, r.z * r.x);
          yaw += 6.2832 * e * select(-1.0, 1.0, r.x > 0.5);
        } else if (v.w < 1.9) {
          // The wave of a tap sweeps it away for good,
          let gone = 1.0 - exp(-1.3 * v.w); up = sat(v.w * 4.0);
          p += v.xyz * vec3f(1.3, 0.0, 1.3) * mix(0.6, 1.2, r.x) * gone + UP * hard * mix(0.05, 0.42, r.z) * gone * (1.25 - 0.4 * v.w);
          yaw += 5.0 * gone * (r.x - 0.5);
          show *= 1.0 - smoothstep(0.7, 1.6, v.w);
        } else {
          // and when the air is still another comes down in its place.
          let u = sat((v.w - 1.9 - 0.7 * r.x) / 1.3); up = 1.0 - u;
          p += UP * 1.5 * up + vec3f(sin(v.w * 3.1 + r.x * 9.0), 0.0, cos(v.w * 2.7 + r.y * 9.0)) * 0.25 * up;
          show *= smoothstep(0.0, 0.3, u);
        }
        spin += v.w * 7.0 * up; aloft = max(aloft, up); lies = min(lies, 1.0 - up);
      }
    }
    if (float) {
      yaw += t * 0.07 * (r.x - 0.5) + 0.4 * sin(t * 0.11 + r.x * 20.0);
      p += vec3f(sin(t * 0.071 + p.z * 0.3), 0.0, cos(t * 0.063 + p.x * 0.3)) * 0.22;
    }
    let tilt = select(0.42, 0.06, float);
    var n = vec3f((more(r.y, 5.0) - 0.5) * tilt, 1.0, (more(r.y, 6.0) - 0.5) * tilt);
    n += vec3f(sin(spin * 1.7), 0.0, cos(spin * 1.3)) * aloft * 1.6;
    turn = lying(yaw, normalize(n));
  }
  return Flight(p, show, turn, lies);
}
@vertex fn petal(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Solid {
  var k = takeAt(ii, u32(job.subs));
  if (k.show <= 0.0) { return none(); }
  let r = k.thing.r; let s = k.source;
  let koi = k.kind == KOI || k.kind == RISER;
  let calm = k.kind == FALLEN || k.kind == FLOATING || koi; let sort = u32(s.sort.x);
  var f = flightAt(k, job.clock.x);
  if (!calm) {
    // One close by crosses many pixels while the shutter is open. It gets a shorter one, or its pictures would stand apart.
    let away = distance(f.p, view.eye.xyz);
    let short = clamp(away / 8.0, 0.25, 1.0);
    k.back *= smear(f.p, 7.0);
    // A tree's own leaves are few and large: they get a longer look, so that a fast one blurs, and the nearest are out of focus.
    f = flightAt(k, mix(job.clock.x, k.t, select(short, max(short, 0.6) * 3.5, sort == 1u)));
    if (sort == 1u || sort == 3u) { k.shift *= 1.0 + clamp(4.0 / away - 1.0, 0.0, 0.8) * job.size.y / 1080.0; }
  }
  let p = f.p; let turn = f.turn; var show = f.show;
  let toEye = view.eye.xyz - p; let z = length(toEye);
  var long = mix(s.look.x, s.look.y, select(more(r.y, 7.0), sq(more(r.y, 7.0)), sort == 1u));
  if (k.kind == FALLS && W_STREAMS[u32(s.size.w)].kind == ${HERO}u) { long *= 1.4; }
  let rings = k.kind == FALLS || (touched() && k.kind == FLURRY); let burst = touched() && k.kind == BURST;
  // How much it lies flat on something: that decides how small it may get and how the light takes it.
  let flat0 = select(f32(calm), f.lies, rings || k.kind == FALLEN);
  // Larger things keep farther from the lens.
  if (!calm) { show *= smoothstep(1.9, 2.7, z / max(1.0, long / 0.06)); }
  if (show <= 0.004 || unseen(p, long + 0.05)) { return none(); }
  // Never thinner than the picture can show: far ones, and flat ones seen from low down, are drawn a little larger and fainter.
  var least = mix(2.6, 2.1 / sqrt(clamp(abs(toEye.y) / z, 0.12, 1.0)), flat0) * job.size.y / 1080.0;
  // What a tap has set free is for the eye that waits for it.
  if (rings) { least *= select(1.5, 3.4, k.kind == FLURRY); }
  if (burst) { least *= 3.2; }
  let grow = max(1.0, least / (long * pixels(p)));
  show /= pow(grow, mix(select(0.8, 0.25, touched() && k.kind == FLURRY), select(0.45, 0.2, rings), flat0) * select(1.0, 0.4, burst));
  // A blade is ten times as long as wide. One that is thinner than a pixel fades; it would break up into dots.
  if (sort == 4u) { show *= smoothstep(0.5, 1.9, long * grow * 0.12 * pixels(p) * 1080.0 / job.size.y); }

  // A shell, cupped across and along and a little twisted, no two alike.
  let v = points[vi];
  var cup = mix(0.35, 1.15, more(r.y, 8.0)); var bow = mix(-0.35, 0.65, more(r.y, 9.0)); var twist = (more(r.y, 10.0) - 0.5) * 1.1;
  if (sort == 1u) { cup *= mix(0.4, 1.5, more(r.y, 14.0)); bow = mix(-0.9, 1.1, more(r.y, 9.0)); twist *= 1.8; }
  if (sort == 5u) { cup *= 0.2; bow = mix(-1.0, 1.0, more(r.y, 9.0)) + 0.35 * sin(k.t * 3.1 + r.x * 30.0); }
  if (koi) { cup = -0.6; bow = 0.0; twist = 0.0; }
  var xy = v.at.xy;
  // A stalk thinner than a pixel would be a row of dots: it is left out.
  if (sort == 1u && v.tone < 0.1 && 0.024 * long * grow * pixels(p) < 1.6) { xy.y = -0.06; }
  if (koi) {
    // A slow wave from the head to the tail.
    let tail = sq(sat(0.42 - xy.y)); xy.x += sin(k.t * 2.4 * mix(0.8, 1.2, r.y) + xy.y * 5.5 + r.x * 30.0) * 0.17 * tail;
  }
  let q = vec3f(xy, cup * xy.x * xy.x + bow * xy.y * xy.y + twist * xy.x * xy.y - 0.05 + v.at.z);
  let bent = normalize(vec3f(-2.0 * cup * xy.x - twist * xy.y, -2.0 * bow * xy.y - twist * xy.x, 1.0));
  let w = p + turn * q * long * grow;

  let air = airTo(p);
  let pale = more(r.y, 11.0);
  let tip = mix(s.tint.rgb, vec3f(0.93, 0.8, 0.86), pale * 0.45);
  var color = mix(tip * vec3f(0.96, 0.62, 0.78), tip, smoothstep(0.0, 0.5, v.tone));
  if (sort > 0u) {
    // No two leaves of one tree are the same gold: some still green, some already brown.
    let other = more(r.y, 12.0);
    var own = s.tint.rgb * mix(0.72, 1.2, pale);
    if (sort == 1u) { own = mix(own, own * vec3f(0.7, 1.05, 1.3), smoothstep(0.75, 1.0, other)); own = mix(own, own * vec3f(0.8, 0.6, 0.6), smoothstep(0.2, 0.0, other)); }
    if (sort == 3u) { own = mix(own, own * vec3f(1.15, 0.5, 0.45), smoothstep(0.6, 1.0, other)); }
    color = mix(own * vec3f(0.85, 0.95, 0.7), own, smoothstep(0.0, 0.5, v.tone));
    // The fan is darker towards its stalk and in its pleats.
    if (sort == 1u) { color = own * mix(vec3f(0.50, 0.55, 0.40), vec3f(1.06), smoothstep(0.15, 1.0, v.tone)) * (0.84 + 0.16 * cos(xy.x * 38.0)); }
  }
  if (koi) {
    // White with red saddles, or gold, or all red.
    let coat = more(r.y, 13.0); let mark = sin(v.at.y * mix(9.0, 15.0, coat) + r.x * 40.0) + 0.5 * sin(v.at.y * 23.0 + v.at.x * 16.0 + r.z * 9.0);
    let red = vec3f(0.62, 0.075, 0.02);
    color = mix(s.tint.rgb, red, select(smoothstep(-0.1, 0.25, mark), select(1.0, 0.0, coat > 0.9), coat > 0.8));
    if (v.tone > 1.5) { color = s.tint.rgb * 0.8; }
    // Under the water it is dim and greenish; its back comes clear as it breaks the surface.
    let up = select(0.12, f.lies, k.kind == RISER);
    color *= mix(vec3f(0.55, 0.68, 0.66), vec3f(1.15), up);
    show *= mix(0.75, 0.95, up);
  }
  let sun = sunAt(p + UP * 0.05 * flat0);
  // Thin as it is, a petal before the sky lets the sky's own light through.
  let ray = -toEye / z;
  let on = view.stillViewProj * vec4f(p, 1.0);
  let veil = textureSampleLevel(tMist, sLinear, vec3f(on.xy / max(on.w, 0.1) * vec2f(0.5, -0.5) + 0.5, 1.0), 0.0);
  let behind = (veil.rgb + veil.a * skyColor(tSky, sLinear, normalize(vec3f(ray.x, max(ray.y, 0.02), ray.z)), 0.3)) * PI * 1.4 * smoothstep(-0.12, 0.05, ray.y) * (1.0 - flat0);
  // A shaken tree's petals are what the tap was for: the low sun shines through them, in the hill's shade too, so that they
  // show pink over the dark water and are not specks against the bright cloud.
  var glow = vec3f(0.0);
  if (touched() && k.kind == FLURRY) {
    color = mix(tip * vec3f(0.95, 0.66, 0.8), mix(tip, vec3f(1.0, 0.76, 0.82), pale), smoothstep(0.0, 0.6, v.tone));
    glow = (env.sunLight.rgb * 0.65 + env.skyLight.rgb * 0.8) * mix(1.0, 0.45, f.lies);
  }
  // A back just out of the water is wet and shines.
  let sheen = select(1.0, 2.5 * f.lies, k.kind == RISER);
  return Solid(onFilm(w, k), turn * bent, vec4f(color, mix(THIN[sort], 0.25, flat0)), view.eye.xyz - w, env.sunLight.rgb * sun,
    vec4f(skyOn() * mix(0.95, select(1.3, 2.2, rings), flat0) + behind + lampsAt(p) + glow, sheen), air, vec4f(show * k.part, mix(0.06, 0.12, flat0), flat0 * (0.1 + 0.006 * z), select(0.0, 0.42, sort > 0u && sort < 4u && !calm)));
}
`;

/** Birds, cranes and butterflies. */
export const WINGS = /* wgsl */ `
${HEAD}
${SOLID}
/** How badly it has just been frightened, 0 to 1: then it does not glide. */
var<private> fright: f32 = 0.0;
/**
 * Birds shy away from a tap near them, near as the eye sees it: up and off, and home again in a while. Not when a crane is called.
 * And the hand and its waves carry them a little.
 */
fn shy(p: vec3f, t: f32) -> vec3f {
  if (!touched()) { return vec3f(0.0); }
  var o = touchDrift(p, t) * 0.8; let v = p - view.eye.xyz;
  for (var i = 0; i < i32(env.touched.y); i++) {
    let ray = normalize(env.taps[i].xyz - view.eye.xyz); let age = t - env.taps[i].w; let along = dot(v, ray);
    if (age <= 0.0 || along <= 0.0 || env.tapKind[i] == TAP_CRANE) { continue; }
    let off = v - ray * along; let d = length(off); let wide = 1.5 + 0.10 * along;
    let k = exp(-sq(d / wide)) * smoothstep(0.03, 1.1, age) * (1.0 - smoothstep(1.4, 3.9, age));
    o += (off / (d + 0.12 * wide) + UP * 0.55) * wide * k; fright = max(fright, k);
  }
  return o;
}
/** Where a flying thing is; the ways it looks and leans follow from where it is a moment later. */
fn birdAt(k: Take, t: f32) -> vec4f {
  let s = k.source; let o = k.thing.at; let r = k.thing.r;
  let long = 2.0 * s.size.x;
  let gone = t * s.pace.x + s.size.w * long;
  let lap = floor(gone / long);
  let u = gone - lap * long;
  let way = vec3f(sin(s.pace.z), 0.0, -cos(s.pace.z)); let side = vec3f(-way.z, 0.0, way.x);
  let x = u - 0.5 * long + o.x;
  let turns = 11.0 * sin(x * 0.021 + s.pace.w * 7.0) + (more(lap, s.pace.w) - 0.5) * 2.0 * s.size.z;
  let rise = (more(lap + 7.0, s.pace.w) - 0.5) * 2.0 * s.size.y + 4.0 * sin(x * 0.013 + s.pace.w * 3.0);
  let stray = vec3f(sin(t * 0.33 + r.x * 7.0), 0.7 * sin(t * 0.41 + r.x * 13.0), cos(t * 0.27 + r.x * 11.0)) * r.y;
  var p = s.at.xyz + way * x + UP * (o.y + rise) + side * (o.z + turns) + stray;
  // A gust lifts the flock as it passes under it.
  p.y += 1.1 * gustOn(p, t);
  p += shy(p, t);
  return vec4f(p, smoothstep(0.0, 0.14 * long, u) * smoothstep(0.0, 0.14 * long, long - u));
}
fn craneAt(k: Take, t: f32) -> vec3f {
  let s = k.source; let o = k.thing.at;
  let pace = s.pace.x / (0.5 * (s.size.x + s.size.z));
  let a = s.size.w * 2.0 * PI + (t - o.x / abs(s.pace.x)) * pace;
  if (s.sort.z > 0.0) {
    // Round the way to the moon, wherever the lens stands: across it and away along it, a little higher on the far side.
    let m = env.moon.xyz; let side = normalize(cross(m, UP)); let up = cross(side, m);
    // Called, it dips, as a crane bows, and climbs out of it.
    var bow = 0.0;
    for (var i = 2; i < 4; i++) {
      let c = job.live[k.thing.source][i] - 0.35 * k.thing.r.x + (t - job.clock.x);
      bow += -0.8 * smoothstep(0.0, 0.7, c) * (1.0 - smoothstep(0.7, 1.5, c)) + 1.5 * smoothstep(0.8, 2.6, c) * (1.0 - smoothstep(3.2, 5.8, c));
    }
    return view.eye.xyz + m * (s.sort.z + sin(a) * s.size.z) + side * cos(a) * s.size.x * o.z + up * (sin(a) * s.size.y + o.y + bow);
  }
  let p = s.at.xyz + vec3f(cos(a) * s.size.x * o.z, s.size.y * sin(a * 1.7 + s.pace.w) + o.y, sin(a) * s.size.z * o.z);
  return p + shy(p, t);
}
fn butterflyAt(k: Take, t0: f32) -> vec3f {
  let s = k.source; let r = k.thing.r;
  let t = t0 * mix(0.8, 1.25, r.y) * s.pace.x + r.x * 90.0;
  let loops = vec3f(sin(t * 0.37 + r.y * 6.0) + 0.45 * sin(t * 0.91), sin(t * 0.53 + r.z * 6.0) + 0.3 * sin(t * 1.27 + 1.0), cos(t * 0.31 + r.z * 4.0) + 0.45 * sin(t * 0.83 + 2.0));
  let darts = vec3f(sin(t * 2.9 + r.z * 9.0), sin(t * 4.1 + r.x * 5.0), cos(t * 3.3)) * 0.11;
  let p = s.at.xyz + k.thing.at * s.size.xyz * 0.35 + loops * s.size.xyz * 0.55 + darts;
  return p + shy(p, t0);
}
/** Swallows and bats: wide loops, never the same twice. A bat (lift) also jinks. */
fn dartAt(k: Take, t: f32) -> vec3f {
  let s = k.source; let r = k.thing.r;
  let a = t * s.pace.x * mix(0.8, 1.2, r.y) / (0.62 * (s.size.x + s.size.z)) + r.x * 100.0;
  let v = vec3f(sin(a + r.y * 6.3) + 0.45 * sin(a * 2.3 + r.z * 9.0), 0.7 * sin(a * 1.3 + r.z * 6.3) + 0.3 * sin(a * 2.9 + r.x * 11.0), cos(a * 0.9 + r.x * 7.0) + 0.45 * cos(a * 2.1 + r.y * 5.0)) / 1.4;
  let p = s.at.xyz + (k.thing.at * 0.25 + v * 0.8) * s.size.xyz + vec3f(sin(t * 4.3 + r.x * 9.0), sin(t * 5.3 + r.y * 9.0), cos(t * 3.7 + r.z * 9.0)) * s.look.z;
  return p + shy(p, t);
}
/** Small birds that burst up from behind a ridge, swing out and come home. The last number: 1 while they are out. */
fn flushAt(k: Take, t: f32) -> vec4f {
  let s = k.source; let r = k.thing.r; let o = k.thing.at;
  let u = fract(t / s.pace.y + s.size.w) * s.pace.y - r.x * 0.9;
  let out = min(13.0, s.pace.y); let q = sat(u / out);
  let e = q * q * (3.0 - 2.0 * q); let a = 2.0 * PI * e;
  let way = vec3f(sin(s.pace.z), 0.0, -cos(s.pace.z)); let side = vec3f(-way.z, 0.0, way.x);
  let loose = 0.4 + 3.0 * sin(PI * e);
  let p = s.at.xyz + way * sin(a) * s.size.x + side * (1.0 - cos(a)) * 0.5 * s.size.z + UP * pow(sin(PI * e), 0.7) * s.size.y
    + o * vec3f(1.3, 0.7, 1.3) * loose + vec3f(sin(t * 1.9 + r.x * 9.0), sin(t * 2.7 + r.y * 9.0), cos(t * 2.1 + r.z * 9.0)) * 0.35 * loose;
  return vec4f(p, step(0.001, q) * step(q, 0.999));
}
/** A dragonfly hangs in the air, then is somewhere else. */
fn hoverAt(k: Take, t: f32) -> vec3f {
  let s = k.source; let r = k.thing.r;
  let turn = t / mix(1.3, 2.4, r.y) + r.x * 50.0; let n = floor(turn); let q = smoothstep(0.0, 0.32, fract(turn));
  let a = vec3f(more(r.y, n), more(r.z, n), more(r.x, n)); let b = vec3f(more(r.y, n + 1.0), more(r.z, n + 1.0), more(r.x, n + 1.0));
  return s.at.xyz + (mix(a, b, q) * 2.0 - 1.0) * s.size.xyz * 0.45 + k.thing.at * s.size.xyz * 0.55 + vec3f(sin(t * 2.1 + r.x * 9.0), sin(t * 2.9), cos(t * 1.7)) * 0.03;
}
/** The way of a dragonfly that dips its tail: in low, down two or three times along a line, and away. */
fn dipAt(k: Take, t: f32) -> vec4f {
  let i = u32(k.source.size.w);
  let n = eventFor(i, i32(k.thing.r.w), i32(k.source.look.z), t, 3.0);
  let e = wEvent(i, n); let age = t - e.t; let beat = ${DIP_S.toFixed(2)};
  let way = wDipWay(i, n); let level = W_PONDS[W_STREAMS[i].pond].y + 0.045;
  var along = age / beat; var up = 0.34 * abs(sin(PI * along));
  if (age < 0.0) { along = age * 2.2; up = -age * (0.35 - 0.05 * age); }
  if (age > 2.0 * beat) { let a = age - 2.0 * beat; along = 2.0 + a * (1.6 + 0.6 * a); up = a * (0.45 + 0.25 * a); }
  let q = e.at + way * W_DIP_M * along;
  return vec4f(q.x, level + up, q.y, smoothstep(-3.0, -2.1, age) * (1.0 - smoothstep(2.2, 3.3, age - 2.0 * beat)));
}
const TONES = array<vec3f, 6>(vec3f(1.0), vec3f(0.018, 0.018, 0.021), vec3f(0.42, 0.03, 0.02), vec3f(0.16, 0.15, 0.1), vec3f(0.78), vec3f(0.12));
@vertex fn wing(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Solid {
  var k = takeAt(ii, u32(job.subs));
  var show = k.show;
  if (show <= 0.0) { return none(); }
  let r = k.thing.r; let s = k.source; let t = k.t;
  let v = points[vi];
  var p: vec3f; var ahead: vec3f; var before: vec3f;
  var arm = 0.0; var hand = 0.0; var bob = 0.0; var elbow = 0.47; var lean = 4.0; var through = 0.0; var apart = 0.4;
  if (k.kind == BIRDS) {
    let b = birdAt(k, t);
    p = b.xyz; show *= b.w;
    ahead = birdAt(k, t + 0.4).xyz; before = birdAt(k, t - 0.4).xyz;
    // Large birds beat slowly, small ones fast, and all rest their wings now and then.
    let beat = 6.2832 * 3.9 / max(s.look.x, 0.6) * mix(0.9, 1.1, r.x);
    let work = max(smoothstep(-0.55, 0.1, sin(t * mix(0.5, 0.8, r.z) + r.x * 40.0)), fright);
    let a = t * beat + r.x * 50.0;
    arm = 0.12 + 0.62 * sin(a) * work; hand = -0.06 + 0.86 * sin(a - 0.6) * work; bob = -0.07 * sin(a) * work;
  } else if (k.kind == CRANES) {
    p = craneAt(k, t);
    ahead = craneAt(k, t + 0.5); before = craneAt(k, t - 0.5);
    // A few slow beats, then a long glide on wings held a little up.
    let a = t * mix(9.2, 10.4, r.x) + r.x * 40.0;
    let work = max(smoothstep(-0.35, 0.35, sin(t * 0.62 + r.x * 25.0) + 0.25), fright);
    arm = mix(0.1, 0.06 + 0.42 * sin(a), work); hand = mix(-0.02, -0.1 + 0.62 * sin(a - 0.75), work); bob = -0.05 * sin(a - 0.2) * work;
    lean = 1.6; through = 0.5; elbow = 0.58; apart = 0.5;
    if (s.sort.z > 0.0) {
      // Large and near: slower beats, and wings held up in a V between them.
      let b = t * mix(5.0, 5.6, r.x) + r.x * 40.0;
      arm = mix(0.30, 0.20 + 0.46 * sin(b), work); hand = mix(0.14, 0.04 + 0.58 * sin(b - 0.75), work); bob = -0.05 * sin(b - 0.2) * work;
    }
    // Called, it beats its wings hard and high for a few seconds.
    for (var i = 2; i < 4; i++) {
      let called = job.live[k.thing.source][i] - 0.35 * r.x;
      if (called <= 0.0 || called >= 6.0) { continue; }
      let b = called * 6.2832 / 0.95; let hard = smoothstep(0.0, 0.4, called) * (1.0 - smoothstep(3.0, 5.0, called));
      arm = mix(arm, 0.16 + 0.80 * sin(b), hard); hand = mix(hand, -0.02 + 0.86 * sin(b - 0.7), hard); bob = mix(bob, -0.10 * sin(b), hard);
    }
    if (s.sort.x > 6.5) {
      // A hawk hangs on the rising air: wings in a shallow V, a few beats once in a while.
      let beats = smoothstep(0.82, 0.95, sin(t * 0.29 + r.x * 25.0)); let b = t * 13.0;
      arm = 0.15 + 0.03 * sin(t * 0.9) + 0.45 * sin(b) * beats; hand = 0.13 + 0.05 * sin(t * 1.3) + 0.6 * sin(b - 0.7) * beats; bob = -0.05 * sin(b) * beats; through = 0.15;
    }
  } else if (k.kind == SWALLOWS || k.kind == FLUSH) {
    if (k.kind == SWALLOWS) { p = dartAt(k, t); ahead = dartAt(k, t + 0.12); before = dartAt(k, t - 0.12); apart = 0.12; }
    else { let b = flushAt(k, t); p = b.xyz; show *= b.w; ahead = flushAt(k, t + 0.2).xyz; before = flushAt(k, t - 0.2).xyz; apart = 0.2; }
    // Swallows beat in bursts and shoot along on closed wings between; bats never rest.
    let bat = s.look.z > 0.0;
    let work = select(smoothstep(-0.2, 0.2, sin(t * mix(1.7, 2.6, r.z) + r.x * 40.0)), 1.0, bat);
    let a = t * select(41.0, 47.0, k.kind == FLUSH) * mix(0.92, 1.08, r.y) + r.x * 50.0;
    arm = 0.1 + 0.75 * sin(a) * work; hand = -0.05 + 0.9 * sin(a - 0.6) * work - 0.12 * (1.0 - work); bob = -0.06 * sin(a) * work;
    lean = 1.4;
  } else if (k.kind == DIPS) {
    let q = dipAt(k, t);
    p = q.xyz; show *= q.w; ahead = dipAt(k, t + 0.2).xyz; before = 2.0 * p - ahead;
    arm = 0.12; hand = 0.12; through = 0.9; lean = 0.0;
  } else if (s.sort.x > 7.5) {
    p = hoverAt(k, t); p += shy(p, t); ahead = p + (hoverAt(k, floor(t) + 1.7) - hoverAt(k, floor(t) - 1.3)) * 0.02; before = 2.0 * p - ahead;
    arm = 0.12; hand = 0.12; through = 0.9; lean = 0.0;
  } else {
    p = butterflyAt(k, t);
    ahead = butterflyAt(k, t + 0.12); before = butterflyAt(k, t - 0.12);
    let a = t * mix(38.0, 50.0, r.x) + r.x * 60.0;
    let rest = smoothstep(0.75, 0.95, sin(t * 1.1 + r.y * 30.0));
    arm = mix(0.35 + 1.0 * sin(a), 0.5, rest); hand = arm; bob = -0.12 * sin(a) * (1.0 - rest);
    lean = 1.5; through = 0.45; apart = 0.12;
  }
  let span = mix(s.look.x, s.look.y, r.z);
  if (show <= 0.004 || unseen(p, span)) { return none(); }
  // A wing is drawn a few times over: smeared far it stands there doubled.
  k.back *= smear(p, 2.5);
  let step = ahead - before;
  var way = normalize(step + vec3f(0.0, 0.0, 1e-5));
  if (k.kind == BUTTERFLIES && s.sort.x < 7.5) { way = normalize(vec3f(way.x, way.y * 0.35 + 0.25, way.z)); }
  // It leans into its turn as far as the turn needs.
  let curve = ahead + before - 2.0 * p;
  let level = normalize(cross(way, UP) + vec3f(1e-5, 0.0, 0.0));
  let pull = dot(curve, level) / sq(apart) / 9.81;
  var roll = clamp(atan(pull) * lean, -0.75, 0.75);
  let before_moon = k.kind == CRANES && s.sort.z > 0.0;
  if (before_moon) {
    // We look up at them: on the near side of their round a third of a right angle shows both wings, on the far side it takes more.
    let depth = (dot(p - view.eye.xyz, env.moon.xyz) - s.sort.z) / s.size.z;
    roll = select(-1.0, 1.0, pull > 0.0) * (0.60 + 0.38 * sq(sat(depth)));
  }
  let right = level * cos(roll) + cross(level, way) * -sin(roll);
  let up = cross(right, way);

  // The wing folds at the shoulder and at the elbow; the hand trails the arm.
  var q = v.at; var n = v.n;
  if (v.limb > 0.5) {
    let side = sign(q.x); let out = abs(q.x);
    let inner = min(out, elbow); let outer = max(out - elbow, 0.0);
    let base = select(0.05, 0.0, k.kind == BUTTERFLIES);
    let a = select(arm, hand, out > elbow);
    q = vec3f(side * (base + (inner - base) * cos(arm) + outer * cos(hand)), q.y + (inner - base) * sin(arm) + outer * sin(hand), q.z);
    // Pressed against the air, the long feathers bend and the hand twists.
    q.y -= 0.16 * smoothstep(0.4, 1.0, out) * (hand - arm) * q.z;
    n = vec3f(n.x * cos(a) - side * n.y * sin(a), n.y * cos(a) + side * n.x * sin(a), n.z);
  }
  // Neck in a shallow bend, legs trailing low.
  if (before_moon && v.limb < 0.5) { q.y += -0.075 * sin(PI * sat((-0.2 - q.z) / 0.72)) - 0.15 * max(q.z - 0.2, 0.0); }
  q.y += bob;
  let grow = max(1.0, 3.6 * job.size.y / 1080.0 / (span * pixels(p)));
  show /= grow;
  let w = p + (right * q.x + up * q.y - way * q.z) * 0.5 * span * grow;
  let air = airTo(p);
  var color = TONES[u32(v.tone)];
  if (v.tone < 0.5 || v.tone > 3.5) { color *= s.tint.rgb; }
  // What flies high has the sunlit cloud all around and below it.
  let glare = env.sunLight.rgb * select(0.2, 0.0, k.kind == BUTTERFLIES || k.kind == DIPS);
  return Solid(onFilm(w, k), right * n.x + up * n.y - way * n.z, vec4f(color, through * v.limb), view.eye.xyz - w, env.sunLight.rgb * sunAt(p),
    vec4f(skyOn() + glare + lampsAt(p), select(0.35, 0.0, k.kind == BIRDS)), air, vec4f(show * k.part, 0.25, 0.0, 0.0));
}
`;

/** Things that are points of light: fireflies, dust in the sun, embers, sparks. Each is drawn as the streak it leaves while the shutter is open. */
export const GLOWS = /* wgsl */ `
${HEAD}
${FORMATION_CLOCK}
/** size: times its own. f: how far along its way. */
struct Spot { at: vec3f, light: f32, size: f32, f: f32 }
fn spotAt(k: Take, t: f32) -> Spot {
  let s = k.source; let r = k.thing.r; let o = k.thing.at;
  if (k.kind == FIREFLIES) {
    let w = vec3f(sin(t * 0.31 + r.x * 41.0) + 0.4 * sin(t * 0.93 + r.y * 7.0), 0.5 * sin(t * 0.43 + r.y * 23.0) + 0.2 * sin(t * 1.3 + r.x * 9.0), cos(t * 0.27 + r.z * 31.0) + 0.4 * sin(t * 0.81 + r.z * 17.0));
    let beat = fract(t / (s.pace.y * mix(0.8, 1.35, r.y)) + r.x);
    // Lights up quickly, dims slowly, then stays dark for a while.
    let home = s.at.xyz + o * s.size.xyz + w * s.pace.x * 4.0;
    return Spot(home + giveWay(home, t), smoothstep(0.0, 0.12, beat) * (1.0 - smoothstep(0.16, 0.62, beat)), 1.0, 0.0);
  }
  if (k.kind == DRIPS) {
    // A drop from the eave: it gathers speed all the way down, and breaks into a glint where it strikes.
    let at = s.at.xyz + o; let high = at.y - ${GROUND.toFixed(1)}; let fall = sqrt(high / 4.905);
    let age = wDrip(u32(r.w), t, fall);
    if (age >= 0.0) { return Spot(vec3f(at.x, ${GROUND.toFixed(1)} + 0.03 + 0.25 * age, at.z), 0.8 * (1.0 - smoothstep(0.0, 0.16, age)), 1.0 + 2.0 * age, 0.0); }
    let gone = fall + age;
    return Spot(at - UP * 4.905 * gone * gone, smoothstep(0.0, 0.1, gone), 1.0, 0.0);
  }
  if (k.kind == LIGHTS) { return Spot(s.at.xyz + o, 0.88 + 0.12 * sin(t * mix(1.1, 3.7, r.y) + r.x * 40.0), 1.0, 0.0); }
  if (k.kind == DUST) {
    let mid = view.eye.xyz + view.forward.xyz * s.size.z * 0.95;
    var q = o * s.size.xyz + blown(t) * 0.3 * s.sort.y - UP * s.pace.x * t * mix(-0.6, 1.0, r.z) - mid;
    q = (fract(q / (2.0 * s.size.xyz) + 0.5) - 0.5) * 2.0 * s.size.xyz;
    let e = abs(q) / s.size.xyz;
    let p = mid + q + giveWay(mid + q, t) + eddy(mid + q * 2.0 + r.y * 5.0, t * 0.7) * 0.18 + windward(vec2f(0.6 * gustOn(mid + q, t), 0.0)) * s.sort.y;
    return Spot(p, (1.0 - smoothstep(0.75, 0.98, max(e.x, max(e.y, e.z)))) * (0.45 + 0.55 * sq(sin(t * mix(0.6, 1.7, r.y) + r.x * 30.0))), 1.0, 0.0);
  }
  if (k.kind == MOTES) {
    // Eight streams, one from the head of each column. They leave slowly, bend round the sphere and are drawn into it, faster and faster.
    let station = F_STATION[u32((o.x * 0.5 + 0.5) * 7.999)] - F_MID;
    let u = fract(t / (s.pace.y * mix(0.85, 1.2, r.y)) + r.x); let f = pow(u, 1.8);
    let a = atan2(station.z, station.x) + s.pace.x * 2.6 * f * f * (3.0 - 2.0 * f); let far = mix(length(station.xz), 6.4, f);
    // A strand: tight where it starts and ends, loose between.
    let loose = (0.12 + 1.15 * sin(PI * sat(f * 1.05))) * sqrt(abs(o.y)); let turn = o.z * PI + f * 4.0 + t * 0.2;
    let level = mix(8.8, s.size.y, f) + 2.6 * sin(PI * f);
    let p = F_MID + vec3f(cos(a) * far, level, sin(a) * far) + vec3f(-sin(a), 0.0, cos(a)) * cos(turn) * loose + UP * sin(turn) * loose * 0.8;
    // It swells when the light of the ring comes home.
    let surge = 0.75 + 0.9 * exp(-sinceHome(t, f) * 0.9);
    return Spot(p, smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.94, 1.0, u)) * mix(0.22, 1.35, f) * surge, mix(0.55, 1.35, f), f);
  }
  if (k.kind == SPRAY) {
    // Thrown up by the fire all at once and a while after, wild and fast at first; then they hang, sway and go out.
    let age = job.live[k.thing.source][select(2, 3, (u32(r.w) & 1u) == 1u)] + (t - job.clock.x) - 1.3 * r.x * r.x; let all = s.pace.y * mix(0.45, 1.25, r.y); let old = age / all;
    if (age <= 0.0 || old >= 1.0) { return Spot(s.at.xyz, 0.0, 1.0, 0.0); }
    let slow = (1.0 - exp(-1.5 * age)) / 1.5; let strong = mix(0.45, 1.25, r.z);
    var p = s.at.xyz + vec3f(o.x, 0.0, o.z) * s.size.x * 0.7 + (vec3f(o.x, 0.0, o.z) * 0.30 + UP * strong) * s.pace.x * slow - UP * 0.9 * age * age;
    p += windward(vec2f(job.wind.z * 0.3 * age * age, 0.0)) + giveWay(p, t) * min(age, 1.0);
    p += vec3f(sin(t * 5.1 + r.x * 60.0) + 0.6 * sin(t * 9.7 + r.y * 30.0), 0.4 * sin(t * 7.3 + r.z * 20.0), cos(t * 4.7 + r.z * 40.0)) * s.pace.x * 0.035 * age;
    return Spot(p, smoothstep(0.0, 0.04, old) * pow(1.0 - old, 1.3) * (0.7 + 0.3 * sin(t * 23.0 + r.x * 90.0)), 1.0, 0.0);
  }
  let life = s.pace.y * mix(0.55, 1.25, r.y);
  let turn = t / life + r.x;
  let age = fract(turn) * life; let old = fract(turn); let lap = floor(turn);
  if (k.kind == EMBERS) {
    let spot = vec3f(more(r.x, lap) - 0.5, 0.0, more(r.y, lap) - 0.5) * 2.0;
    var p = s.at.xyz + spot * s.size.xyz + UP * s.pace.x * age * (1.15 - 0.35 * old) * mix(0.7, 1.3, r.z);
    p += windward(vec2f(job.wind.z * 0.22 * age * age / (age + 0.6), 0.0));
    let sway = 0.05 + 0.2 * age;
    p += giveWay(p, t) * min(age, 1.0) * 1.2;
    p += vec3f(sin(t * 3.1 + r.x * 50.0) + 0.6 * sin(t * 6.7 + r.y * 30.0), 0.3 * sin(t * 5.3 + r.z * 20.0), cos(t * 2.7 + r.z * 40.0) + 0.6 * cos(t * 5.9 + r.x * 20.0)) * sway * 0.45;
    return Spot(p, smoothstep(0.0, 0.05, old) * pow(1.0 - old, 1.6) * (0.65 + 0.35 * sin(t * 19.0 + r.x * 90.0)) * step(0.35, more(r.z, lap + 3.0)), 1.0, 0.0);
  }
  // Sparks: thrown, pulled down, slowed by the air.
  let v = o * s.pace.x * mix(0.45, 1.2, more(r.y, lap)); let slow = (1.0 - exp(-1.6 * age)) / 1.6;
  return Spot(s.at.xyz + v * slow - UP * 4.905 * age * age * 0.8, smoothstep(0.0, 0.03, old) * pow(1.0 - old, 1.2), 1.0, 0.0);
}
struct Glow {
  @builtin(position) at: vec4f,
  @location(0) @interpolate(flat) ends: vec4f,
  @location(1) @interpolate(flat) light: vec4f,
  /** radius in pixels, distance, share of the light that is its halo */
  @location(2) @interpolate(flat) body: vec3f,
}
@vertex fn glow(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Glow {
  var k = takeAt(ii, 1u);
  k.t = job.clock.x;
  let gone = Glow(OUT, vec4f(0.0), vec4f(0.0), vec3f(1.0));
  if (k.show <= 0.0) { return gone; }
  let s = k.source; let r = k.thing.r;
  let now = spotAt(k, k.t); let was = spotAt(k, k.t - job.shutter * select(select(1.0, 3.0, k.kind == DRIPS), 9.0, k.kind == MOTES));
  let z = dot(now.at - view.eye.xyz, view.forward.xyz);
  var light = now.light * k.show * smoothstep(0.8, 2.0, z);
  if (k.kind == LIGHTS) { light *= smoothstep(60.0, 190.0, z); }
  if (light <= 0.002 || z < 0.5 || unseen(now.at, 0.5)) { return gone; }
  let a = view.stillViewProj * vec4f(now.at, 1.0);
  let b = mix(view.stillViewProj * vec4f(was.at, 1.0), view.prevViewProj * vec4f(was.at, 1.0), job.clock.y);
  if (b.w < 0.2) { return gone; }
  let half = job.size * vec2f(0.5, -0.5);
  let pa = a.xy / a.w * half + job.size * 0.5; var pb = b.xy / b.w * half + job.size * 0.5;
  // In fast flight a mote close by would leave a scratch across the picture.
  let dash = select(26.0, 5.0, k.kind == DUST) * job.size.y / 1080.0;
  pb = pa + (pb - pa) * min(1.0, dash / max(length(pb - pa), 1e-3));
  // Smaller than a pixel it stays a pixel wide and gets fainter.
  let size = mix(s.look.x, s.look.y, select(r.z, r.z * r.z * r.z, k.kind == MOTES)) * now.size * 0.5 * pixels(now.at);
  let radius = max(size, select(0.8, 1.15, k.kind == FIREFLIES) * job.size.y / 1080.0);
  let streak = length(pa - pb);
  light *= pow(min(size / radius, 1.0), select(0.55, 1.1, k.kind == DUST)) * radius / (radius + 0.4 * streak);
  var color = s.tint.rgb; var halo = 0.0;
  if (k.kind == DUST) {
    // Only where the sun strikes, and most of all against it.
    let c = dot(normalize(now.at - view.eye.xyz), env.sunDir.xyz);
    color *= env.sunLight.rgb * sunAt(now.at) * (0.9 * lobe(c, 0.72) + 0.1 * lobe(c, -0.1)) * 0.6;
  } else if (k.kind == FIREFLIES) { halo = 0.07; }
  else if (k.kind == LIGHTS) { halo = select(0.0, 0.035, s.look.y < 4.0); }
  else if (k.kind == DRIPS) { color *= env.skyLight.rgb * 1.6 + env.sunLight.rgb * 0.05 + lampsAt(now.at) * 0.7; }
  else if (k.kind == MOTES) { halo = 0.05; color = mix(vec3f(0.9, 5.2, 3.6), color, smoothstep(0.15, 0.7, now.f + 0.25 * (r.y - 0.5))); }
  else {
    // From yellow through orange to red as it cools.
    color *= mix(vec3f(0.55, 0.22, 0.1), vec3f(1.0), sat(light * 1.4)); halo = 0.02;
  }
  let air = airTo(now.at);
  let pad = radius * select(2.6, 11.0, halo > 0.0) + 1.0;
  let way = select(vec2f(1.0, 0.0), (pa - pb) / max(streak, 1e-4), streak > 1e-3); let side = vec2f(-way.y, way.x);
  let q = points[vi].at.xy; // across -1..1, along 0..1
  let px = mix(pb - way * pad, pa + way * pad, q.y) + side * q.x * pad;
  let ndc = (px - job.size * 0.5) / half;
  // A far light stands inside its lantern or a step before its window, so it may lie a little behind what is drawn there.
  let slack = select(0.0, 1.2 + 0.35 * mix(s.look.x, s.look.y, r.z), k.kind == LIGHTS);
  return Glow(vec4f(ndc * a.w, a.zw), vec4f(pa, pb), vec4f(color * light * air.a, slack), vec3f(radius, z, halo));
}
@fragment fn spot(v: Glow) -> @location(0) vec4f {
  let ab = v.ends.zw - v.ends.xy; let ap = v.at.xy - v.ends.xy;
  let d = length(ap - ab * sat(dot(ap, ab) / max(dot(ab, ab), 1e-6))) / v.body.x;
  let shape = exp(-d * d * 1.5) + v.body.z * exp(-d * 0.55) * sat(1.0 - d / 11.0);
  return vec4f(v.light.rgb * shape * clear(v.at, v.body.y, 0.25 + v.light.w, v.light.w), 0.0);
}
`;

/** Ribbons of smoke that face the lens: a soft veil with one denser thread wandering in it, as where a thin sheet folds. */
export const SMOKE = /* wgsl */ `
${HEAD}
struct Thread {
  @builtin(position) at: vec4f,
  @location(0) light: vec3f,
  /** across -1..1, how dense, distance, where across its thread lies */
  @location(1) body: vec4f,
}
/**
 * The wall of dust that the wave of a tap drives over a floor before it: things of three rows, one behind and over the other, on a
 * ring round the tap. at: the floor's middle; size: how far it reaches, how high the dust gets, how far it runs; size.w: which tap.
 */
struct Drive { tap: vec4f, age: f32, far: f32, turn: f32, up: f32 }
fn driveAt(k: Take, t: f32) -> Drive {
  let s = k.source; let many = i32(s.look.z); let i = i32(k.thing.r.w); let row = f32((i % many) % 3);
  let tap = tapNth(s.size.w, i / many); let n = tapSeed(i % many, tap.w);
  let a = wChance(42u, n, 0u); let b = wChance(42u, n, 1u); let age = t - tap.w - 0.05 - 0.10 * row;
  // It bursts out faster than the wave and tires as it goes.
  let far = 2.0 + s.size.z * (1.0 - exp(-0.95 * max(age, 0.0))) * (1.0 - 0.10 * row) * mix(0.9, 1.06, b);
  return Drive(tap, age, far, (f32(i % many) + 0.8 * a) / f32(many) * 6.2832 * 3.0, (0.35 + 0.5 * row) * mix(0.7, 1.4, a));
}
/** Where the smoke that left \`age\` seconds before t is now. */
fn smokeAt(k: Take, t: f32, age: f32, all: f32) -> vec3f {
  let s = k.source; let r = k.thing.r;
  if (k.kind == RING) {
    let d = driveAt(k, t); let x = (age / all - 0.5) * mix(9.0, 16.0, r.y) * min(1.0, d.far / 9.0);
    let a = d.turn + x / d.far; let out = d.far + 0.8 * sin(x * 0.5 + t * 1.1 + r.x * 40.0) * sat(d.age);
    let grown = 1.0 - exp(-1.1 * max(d.age, 0.0));
    return vec3f(d.tap.x + cos(a) * out, s.at.y + 0.25 + s.size.y * grown * d.up * (1.0 + 0.28 * sin(x * 0.6 - t * 1.3 + r.z * 20.0)), d.tap.z + sin(a) * out);
  }
  if (k.kind == GUSTS) {
    // A veil runs over the floor with the wind, longer than high, and winds as it goes. It comes round again unseen.
    let o = k.thing.at; let long = mix(7.0, 16.0, r.y); let x = (age / all - 0.5) * long;
    let gone = dot(blown(t).xz, job.wind.xy) * s.sort.y * mix(0.85, 1.15, r.z) + 2.0 * gusts(t).x;
    let u = (fract((o.x * s.size.x + gone) / (2.0 * s.size.x) + 0.5) - 0.5) * 2.0 * s.size.x + x;
    return s.at.xyz + windward(vec2f(u, o.z * s.size.z + 0.7 * sin(x * 0.23 + t * 0.6 + r.x * 40.0)))
      + UP * (0.45 + s.size.y * (1.0 + sin(x * 0.35 - t * 0.8 + r.x * 20.0)));
  }
  let left = t - age; let f = age / all; let q = r.x * 40.0;
  // A thread at first; then it sways into slow bends that keep their shape as they climb.
  let loose = s.size.x * pow(f, 0.8) * smoothstep(0.0, 0.16, f);
  var p = s.at.xyz + (vec3f(r.y, 0.5, r.z) - 0.5) * vec3f(0.12, 0.0, 0.12) + UP * s.pace.x * age * (1.12 - 0.12 * f);
  p += windward(vec2f(job.wind.z * (0.26 * age * age / (age + 4.0) + 0.6 * (gustOn(s.at.xyz, t) - gustOn(s.at.xyz, left)) * f), (gusts(t).y - gusts(left).y) * 0.3 * f));
  p += vec3f(
    sin(left * 0.9 + q) + 0.45 * sin(left * 1.7 + q * 1.7 + age * 0.3) + 0.12 * sin(left * 2.9 - age * 0.5 + q),
    0.25 * sin(left * 1.1 + q * 2.0),
    cos(left * 0.8 + q * 1.3) + 0.45 * cos(left * 1.55 + q * 0.7 - age * 0.35) + 0.12 * cos(left * 2.7 + age * 0.4 + q)) * loose * 0.42;
  // A hand through it carries it along, not at the bowl where it rises.
  if (touched()) { p += touchDrift(p, t) * 0.9 * smoothstep(0.02, 0.35, f); }
  return p;
}
@vertex fn smoke(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Thread {
  let k = takeAt(ii, 1u);
  let gone = Thread(OUT, vec3f(0.0), vec4f(0.0));
  if (k.show <= 0.0) { return gone; }
  let s = k.source; let r = k.thing.r; let t = job.clock.x;
  let ring = k.kind == RING; let gust = k.kind == GUSTS || ring;
  if (ring && t < tapNth(s.size.w, i32(r.w) / i32(s.look.z)).w) { return gone; }
  let all = select(1.2 * s.size.y / s.pace.x, 1.0, gust); let near = select(0.16, 0.02, gust);
  let v = points[vi].at; // across -1..1, along 0..1
  let f = pow(v.y, 1.15); let age = f * all; let left = t - age;
  let p = smokeAt(k, t, age, all);
  var film = view.stillViewProj * vec4f(p, 1.0);
  if (film.w < 0.5) { return gone; }
  // The way it runs in the picture, over a stretch long enough that a bend does not become a hook.
  let a = view.stillViewProj * vec4f(smokeAt(k, t, max(age - near, 0.0), all), 1.0);
  let b = view.stillViewProj * vec4f(smokeAt(k, t, age + near, all), 1.0);
  let way = normalize((b.xy / max(b.w, 0.1) - a.xy / max(a.w, 0.1)) * job.size + vec2f(0.0, 1e-4));
  let side = vec2f(-way.y, way.x);
  var wide = mix(0.04, 0.5 * mix(s.look.x, s.look.y, r.z), pow(f, 0.8)) * (0.85 + 0.3 * sin(left * 1.2 + r.y * 40.0));
  if (gust) { wide = 0.5 * mix(s.look.x, s.look.y, r.z) * (0.35 + 0.65 * sin(PI * f)); }
  if (ring) { wide *= 0.45 + 0.8 * driveAt(k, t).age; }
  // Never narrower than the picture can show smoothly.
  let own = wide * pixels(p); let half = max(own, 3.2 * job.size.y / 1080.0);
  film = vec4f(film.xy + side * v.x * half * 2.0 / job.size * film.w, film.zw);
  var strength = 0.13 / (wide + 0.16) * (0.65 + 0.35 * sin(left * 1.1 + r.y * 50.0)) * smoothstep(0.0, 0.07, f) * sq(1.0 - f) * min(own / half, 1.0) * k.show;
  if (gust) {
    let run = dot(p.xz - s.at.xz, job.wind.xy) / s.size.x;
    strength = 0.6 * sq(sin(PI * f)) * smoothstep(-0.45, 0.55, gustOn(p, t)) * (1.0 - smoothstep(0.55, 0.95, abs(run))) * k.show;
  }
  if (ring) {
    let d = driveAt(k, t);
    strength = 0.8 * sq(sin(PI * f)) * smoothstep(0.0, 0.18, d.age) * sq(1.0 - smoothstep(0.35, 3.4, d.age)) * (1.0 - smoothstep(0.93, 1.04, distance(p.xz, s.at.xz) / s.size.x)) * k.show;
  }
  let c = dot(normalize(p - view.eye.xyz), env.sunDir.xyz);
  // A bank of dust hands its light on within itself: the shadow of one banner is a soft dimness in it, not a cut.
  var sun = sunAt(p);
  if (ring) {
    let d = driveAt(k, t); let along = normalize(vec3f(d.tap.z - p.z, 0.0, p.x - d.tap.x) + vec3f(1e-4));
    for (var i = 0; i < 6; i++) { let o = f32(i) - 2.5; sun += sunAt(p + along * o * 1.3 + UP * (0.4 + 0.5 * f32(i % 3))); }
    sun = mix(sun / 7.0, 0.55, 0.25);
  }
  let light = s.tint.rgb * (env.sunLight.rgb * sun * (0.8 * lobe(c, 0.55) + 0.25 * lobe(c, -0.1)) * 1.5 + env.skyLight.rgb * 0.24 + lampsAt(p) * 0.16);
  let air = airTo(p);
  return Thread(film, tamed(light) * air.a + air.rgb, vec4f(v.x, strength, film.w, 0.5 * sin(left * 1.5 + r.x * 30.0)));
}
@fragment fn wisp(v: Thread) -> @location(0) vec4f {
  let x = v.body.x;
  let thread = (x - v.body.w) / 0.24;
  let shape = (0.55 * exp(-2.2 * x * x) + 0.8 * exp(-thread * thread)) * sq(1.0 - x * x);
  // Five looks at what stands behind: one alone falls through the gaps of grass and leaves as black specks.
  var free = clear(v.at, v.body.z, 0.8, 0.15);
  for (var i = 0; i < 4; i++) { free += clear(v.at + vec4f(f32(i & 1) * 3.0 - 1.5, f32(i >> 1) * 3.0 - 1.5, 0.0, 0.0), v.body.z, 0.8, 0.15); }
  let a = 1.0 - exp(-v.body.y * shape * free * 0.2);
  return vec4f(v.light, 0.85) * a;
}
`;

/**
 * Sky lanterns 孔明灯: a bag of thin paper over a ring of split bamboo, a small flame in its mouth. Each is one picture that
 * faces the lens; the fragment finds the paper along its own ray, so edges, creases and the look up into the mouth are
 * right at any size, and a far one is a point of light at no cost.
 */
export const LANTERNS = /* wgsl */ `
${HEAD}
struct Lantern {
  @builtin(position) at: vec4f,
  /** place on the picture in lantern heights */
  @location(0) q: vec2f,
  /** the ray, and the picture's right and up, as the lantern itself sees them */
  @location(1) @interpolate(flat) ray: vec3f,
  @location(2) @interpolate(flat) right: vec3f,
  @location(3) @interpolate(flat) up: vec3f,
  /** pixels one height takes up, distance, how much of the body is there, strength of its glow */
  @location(4) @interpolate(flat) body: vec4f,
  @location(5) @interpolate(flat) tint: vec4f,
  @location(6) @interpolate(flat) air: vec4f,
  /** light of the evening on the paper; how wide its glow in the cloud is, heights */
  @location(7) @interpolate(flat) sky: vec4f,
}
${SENT_WGSL}
/** As lanternAt in passes/life/tables.ts, with the sway of the air. */
fn lanternAt(k: Take, t: f32, age: f32) -> vec3f {
  let s = k.source; let r = k.thing.r; let o = k.thing.at;
  var p = vec3f(s.at.x + o.x * s.size.x, o.y + s.pace.x * mix(0.75, 1.3, r.y) * age, s.at.z + o.z * s.size.z);
  p += windward(vec2f(job.wind.z * 0.35 * s.sort.y * age * mix(0.8, 1.2, r.y), 0.0));
  p += giveWay(p, t) * 0.3;
  return p + vec3f(sin(t * 0.17 + r.x * 40.0), 0.35 * sin(t * 0.23 + r.y * 30.0), cos(t * 0.14 + r.z * 50.0)) * 1.1 + vec3f(sin(t * 0.53 + r.z * 40.0), 0.0, cos(t * 0.47 + r.x * 30.0)) * 0.22;
}
@vertex fn lantern(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Lantern {
  let k = takeAt(ii, 1u);
  let gone = Lantern(OUT, vec2f(0.0), UP, UP, UP, vec4f(0.0), vec4f(0.0), vec4f(0.0), vec4f(0.0));
  if (k.show <= 0.0) { return gone; }
  let s = k.source; let r = k.thing.r; let t = job.clock.x;
  let mine = k.kind == SENT; let a = job.sent[u32(r.w) * 2u]; let b = job.sent[u32(r.w) * 2u + 1u];
  if (mine && b.w <= t) { return gone; }
  let life = select(s.pace.y, b.w - a.w, mine); let age = select(fract(t / s.pace.y + r.x) * s.pace.y, t - a.w, mine);
  var p: vec3f;
  if (mine) {
    // It sways more the longer it has been in the air.
    p = sentPlace(a, b, age, job.wind.xy) + (vec3f(sin(t * 0.31 + r.x * 40.0), 0.3 * sin(t * 0.43 + r.y * 30.0), cos(t * 0.27 + r.z * 50.0)) * 0.7 + vec3f(sin(t * 0.83 + r.z * 40.0), 0.0, cos(t * 0.71 + r.x * 30.0)) * 0.12) * smoothstep(b.z * 0.9, b.z + 9.0, age);
    p += giveWay(p, t) * 0.3 * smoothstep(0.0, 1.0, age);
  } else { p = lanternAt(k, t, age); }
  let toLens = p - view.eye.xyz; let z = length(toLens); let d = toLens / z;
  // Under the cloud's top there is only a glow, which gathers as it comes up.
  let over = p.y - (k.thing.at.y - s.at.y);
  let free = select(smoothstep(-2.0, 6.0, over), 1.0, mine);
  let there = k.show * select(smoothstep(0.0, 6.0, age) * smoothstep(0.0, 0.12 * life, life - age), smoothstep(0.0, 0.25, age) * smoothstep(0.0, 2.5, b.w - t), mine) * smoothstep(5.0, 9.0, z);
  if (there <= 0.003 || unseen(p, 7.0)) { return gone; }
  let long = mix(s.look.x, s.look.y, more(r.z, 1.0)); let px = pixels(p) * long;
  let wide = mix(5.0, 1.35, free); // glow, in heights
  let half = max(px * wide, 3.5) + 1.5;

  // It hangs under its warm air: hardly tilted, turning slowly.
  let turn = r.x * 40.0 + t * 0.05 * (r.y - 0.5) + 0.3 * sin(t * 0.11 + r.z * 9.0);
  let axis = normalize(vec3f(0.07 * sin(t * 0.61 + r.x * 20.0) + 0.04 * job.wind.x, 1.0, 0.07 * cos(t * 0.53 + r.y * 20.0) + 0.04 * job.wind.y));
  let x = normalize(cross(axis, vec3f(sin(turn), 0.0, cos(turn)))); let own = mat3x3f(x, axis, cross(x, axis));
  let right = normalize(cross(d, UP)); let up = cross(right, d);
  var o: Lantern;
  let corner = vec2f(points[vi].at.x, points[vi].at.y * 2.0 - 1.0);
  let c = view.stillViewProj * vec4f(p, 1.0);
  o.at = vec4f(c.xy + corner * half * 2.0 / job.size * c.w, c.zw);
  o.q = corner * half / px;
  o.ray = d * own; o.right = right * own; o.up = up * own;
  o.body = vec4f(px, dot(toLens, view.forward.xyz), there * free, there * mix(0.35, 1.0, free));
  // The flame draws and sinks a little, far too slowly to flicker.
  var breath = 1.0 + 0.07 * sin(t * 0.9 + r.x * 60.0) + 0.04 * sin(t * 2.1 + r.y * 60.0);
  // A visitor's has only just been lit: the flame catches, flares and settles.
  if (mine) { breath *= mix(0.35, 1.0, smoothstep(0.0, 0.7, age)) * (1.0 + 0.45 * smoothstep(0.3, 1.0, age) * exp(-max(age - 1.0, 0.0) * 0.5)); }
  o.tint = vec4f(s.tint.rgb * breath * mix(0.8, 1.15, more(r.z, 2.0)), more(r.z, 3.0));
  o.air = airTo(p);
  o.sky = vec4f(skyOn() * 0.12, wide);
  return o;
}
/** Half as wide as this at a height of -0.5 (the mouth) to 0.5 (the crown). */
fn girth(y: f32) -> f32 {
  let u = sat(y + 0.5);
  return mix(0.265, 0.405, smoothstep(0.0, 0.66, u)) * sqrt(max(1.0 - pow(max((u - 0.62) / 0.38, 0.0), 2.6), 0.0));
}
/** Six sheets glued edge to edge: a little flatter between the seams. */
fn paperAt(p: vec3f) -> f32 {
  let a = atan2(p.z, p.x) * 0.9549; let s = abs(fract(a) - 0.5) * 2.0;
  return (length(p.xz) - girth(p.y) * (0.965 + 0.035 * s * s)) * 0.72;
}
const FIRE = vec3f(0.0, -0.36, 0.0);
/** The lantern along one ray: its light, and whether the ray meets it (a share at its edge). at: place in lantern heights. */
fn lookAt(v: Lantern, at: vec2f) -> vec4f {
  let px = v.body.x; let d = v.ray; let origin = v.right * at.x + v.up * at.y - d * 0.75;
  var least = 1.0; var hit = false; var inside = false; var p = origin; var s = 0.0;
  // Looking up into the mouth: the flame and the lit paper behind it.
  if (d.y > 0.02) {
    let m = origin + d * ((-0.5 - origin.y) / d.y);
    if (length(m.xz) < 0.25) { inside = true; hit = true; p = m; }
  }
  if (!hit) {
    for (var i = 0; i < 16; i++) {
      p = origin + d * s;
      let g = max(paperAt(p), abs(p.y) - 0.5);
      least = min(least, g);
      if (g < 0.004) { hit = true; break; }
      s += max(g, 0.006);
      if (s > 1.5) { break; }
    }
  }
  let there = select(sat(1.0 - least * px * 1.1), 1.0, hit);
  if (there <= 0.0) { return vec4f(0.0); }
  // The flame as it shows past the rim or through the paper: a small soft leaf of light.
  let q = origin + d * max(dot(FIRE - origin, d), 0.0) - FIRE;
  let leaf = length(q * vec3f(1.0, 0.55, 1.0));
  if (inside) {
    let back = p + d * 0.55; let e = 0.2 / (0.06 + dot(back - FIRE, back - FIRE));
    return vec4f(v.tint.rgb * vec3f(1.05, 1.12, 1.2) * (0.7 + 0.65 * e) + vec3f(5.5, 3.6, 1.5) * exp(-sq(leaf / 0.055)), 1.0);
  }
  let h = 0.02; let y = clamp(p.y, -0.49, 0.49); let turn = atan2(p.z, p.x);
  let slope = (girth(y + h) - girth(y - h)) / (2.0 * h);
  let n = normalize(vec3f(p.x, -slope * length(p.xz), p.z));
  let to = FIRE - p; let r2 = dot(to, to);
  // Light goes round and round inside the bag, so its head glows too, only deeper in colour.
  let strength = 0.25 + 0.13 * sat(dot(-n, to) / sqrt(r2)) / (r2 + 0.05);
  let face = pow(sat(abs(dot(n, d))), 0.6);
  let crease = 0.92 + 0.08 * sin(p.y * 31.0 + turn * 5.0 + v.tint.a * 40.0) * sin(turn * 11.0 + p.y * 9.0);
  var lit = v.tint.rgb * mix(vec3f(1.0, 0.68, 0.36), vec3f(1.0, 1.25, 1.7), sat(strength * 0.95 - 0.27)) * strength * 1.3 * mix(0.5, 1.0, face) * crease;
  let seam = abs(fract(turn * 0.9549 + 0.5) - 0.5) * girth(y) * 1.05;
  lit *= 1.0 - 0.3 * (1.0 - smoothstep(0.004, 0.016 + 1.0 / px, seam));
  lit += vec3f(1.0, 0.62, 0.24) * 0.6 * exp(-sq(leaf / 0.12)) * face;
  // The sect's own sign, brushed on: a sun on some, a crescent on others. Many carry none.
  let w = vec2f((fract(turn / PI) - 0.5) * PI * girth(y), p.y - 0.08);
  let moon = max(length(w) - 0.105, 0.095 - length(w - vec2f(0.0, 0.05)));
  let sign = select(abs(length(w) - 0.085) - 0.02, moon, v.tint.a > 0.65);
  if (v.tint.a > 0.35) { lit *= 1.0 - 0.6 * smoothstep(1.0 / px, -0.6 / px, sign) * smoothstep(20.0, 45.0, px); }
  lit += v.sky.rgb * (0.6 + 0.4 * n.y);
  // The ring of bamboo at its mouth.
  lit *= 1.0 - 0.6 * smoothstep(-0.465, -0.485, p.y);
  return vec4f(lit, 1.0) * there;
}
@fragment fn paper(v: Lantern) -> @location(0) vec4f {
  let px = v.body.x; let far = length(v.q);
  // Needles before it are drawn as a grain that changes with every picture: over nine pixels it is even.
  var free = 0.0;
  for (var i = 0; i < 9; i++) { free += clear(v.at + vec4f(f32(i % 3) - 1.0, f32(i / 3) - 1.0, 0.0, 0.0), v.body.y, 1.0, 0.0) / 9.0; }
  if (free <= 0.0) { discard; }
  // What the haze round it catches.
  let edge = sat(1.0 - far / v.sky.w);
  let glow = v.tint.rgb * vec3f(1.0, 0.8, 0.62) * sq(edge) * (0.05 / (0.1 + far * far)) * v.body.w * 0.85;
  // Far off it is a point: as much light as its body would give.
  let near = smoothstep(4.0, 8.0, px);
  let spot = max(px * 0.36, 0.95); let point = exp(-sq(far * px / spot) * 0.9) * min(1.0, sq(px * 0.42 / spot) + 0.12) * (1.0 - near);
  var seen = vec4f(v.tint.rgb * vec3f(1.0, 1.1, 1.2) * 2.2, 0.8) * point;
  if (near > 0.0 && far < 0.68) {
    // Four rays to a pixel: rim, creases and sign are finer than one.
    for (var i = 0; i < 4; i++) { seen += lookAt(v, v.q + (vec2f(f32(i & 1), f32(i >> 1u)) - 0.5) * 0.5 / px) * 0.25 * near; }
  }
  seen *= v.body.z;
  return vec4f((seen.rgb + glow) * v.air.a + v.air.rgb * seen.a, seen.a) * free;
}
`;
