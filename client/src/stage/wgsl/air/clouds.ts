import { CLOUDS, SEA_CAP, SEA_CLIMB, SEA_KEYS, SEA_SHAPE } from "../../scene/layout";
import { POUR_EDGE } from "../../scene/sea";
import { HEIGHTS } from "../../passes/air/standin";
import { envBlock } from "../../passes/frame";
import { COMMON } from "../common";
import { SCREEN_HEAD } from "../light";
import { SKY_VIEW } from "./atmosphere";
import { DENT_AT } from "./dents";
import { CLOUD_BOX, SUN_LOOKUP } from "./reach";

const f = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));
const vec = (...x: number[]) => `vec${x.length}f(${x.map(f).join(", ")})`;

/** Integer hashes, so the same cloud grows on every card. Tiles on itself. r, g = heaped puffs, large and small; b, a = drawn-out veils. All around 0.5. */
export const CLOUD_NOISE = /* wgsl */ `
@group(0) @binding(0) var dst: texture_storage_3d<rgba8unorm, write>;
fn scramble(v0: vec3u) -> vec3u {
  var v = v0 * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> vec3u(16u);
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
fn cell(i: vec3i, n: i32, seed: u32) -> vec3f { return vec3f(scramble(vec3u((i % n + n) % n) + seed) >> vec3u(8u)) / 16777216.0; }
fn puffs(p: vec3f, n: i32, seed: u32) -> f32 {
  let q = p * f32(n); let i = vec3i(floor(q)); var d = 9.0;
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = i + vec3i(x, y, z);
    let r = q - vec3f(o) - cell(o, n, seed);
    d = min(d, dot(r, r));
  } } }
  return 1.0 - clamp(d, 0.0, 1.0);
}
fn slope(i: vec3i, f: vec3f, n: i32, seed: u32) -> f32 { return dot(cell(i, n, seed) * 2.0 - 1.0, f); }
fn waves(p: vec3f, n: i32, seed: u32) -> f32 {
  let q = p * f32(n); let i = vec3i(floor(q)); let f = fract(q);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  var v: array<f32, 8>;
  for (var k = 0; k < 8; k++) { let o = vec3i(k & 1, (k >> 1) & 1, k >> 2); v[k] = slope(i + o, f - vec3f(o), n, seed); }
  return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + 0.5) / vec3f(textureDimensions(dst));
  let a = puffs(p, 4, 11u); let b = puffs(p, 8, 23u); let c = puffs(p, 16, 37u); let d = puffs(p, 32, 53u);
  let smoothSum = waves(p, 4, 71u) + waves(p, 8, 83u) * 0.5 + waves(p, 16, 97u) * 0.25 + waves(p, 32, 101u) * 0.125;
  // Crests of a wave field, folded: thin bright threads.
  let threads = 1.0 - abs(waves(p, 8, 113u)) * 2.6 - abs(waves(p, 16, 127u)) * 1.3;
  textureStore(dst, id, vec4f(
    (a * 0.6 + b * 0.27 + c * 0.13 - 0.62) * 1.25 + 0.5,
    (b * 0.55 + c * 0.3 + d * 0.15 - 0.62) * 1.3 + 0.5,
    smoothSum * 0.72 + 0.5,
    (threads - 0.55) * 0.9 + 0.5));
}
`;

/** How high the sea behind the ridge may stand at this frame of the flight (layout.ts, seaCap). */
const SEA_CAP_WGSL = /* wgsl */ `
const CAPS = array<vec2f, ${SEA_CAP.length}>(${SEA_CAP.map((k) => vec(...k)).join(", ")});
fn seaCap(at: f32) -> f32 {
  for (var i = 1; i < ${SEA_CAP.length}; i++) { if (at < CAPS[i].x) { return mix(CAPS[i - 1].y, CAPS[i].y, sat((at - CAPS[i - 1].x) / (CAPS[i].x - CAPS[i - 1].x))); } }
  return CAPS[${SEA_CAP.length - 1}].y;
}
fn seaClimb(at: f32) -> f32 { return smoothstep(${f(SEA_CLIMB[0])}, ${f(SEA_CLIMB[1])}, at); }
`;

/** Large slow heave of the sea's surface, metres. */
const SWELL = /* wgsl */ `
fn swell(tex: texture_3d<f32>, s: sampler, p: vec2f) -> f32 {
  let a = textureSampleLevel(tex, s, vec3f(p / 2600.0, 0.21), 0.0);
  let b = textureSampleLevel(tex, s, vec3f(p.yx / 760.0 + 0.4, 0.77), 0.0);
  let c = textureSampleLevel(tex, s, vec3f(p / 1150.0 + 0.13, 0.55), 0.0);
  return (a.b - 0.5) * 34.0 + (b.b - 0.5) * 15.0 + (c.r - 0.5) * 10.0;
}
`;

const EDGE = POUR_EDGE;
export const PLACE_HEAD = /* wgsl */ `
${COMMON}
const BOX = ${vec(CLOUD_BOX.x, CLOUD_BOX.z, CLOUD_BOX.size)};
const EDGE = array<vec2f, ${EDGE.length}>(${EDGE.map((e) => vec(...e)).join(", ")});
/** Across the ridge, towards the gorge. */
const OUT = vec2f(0.4093, 0.9124);
@group(0) @binding(0) var tRock: texture_2d<f32>;
@group(0) @binding(1) var tNoise: texture_3d<f32>;
@group(0) @binding(2) var sWrap: sampler;
/** The first stretch sees other rock beyond the ridge than the later flight: 0 = that, 1 = this. */
var<private> later: f32 = 0.0;
fn rockAt(i: vec2i) -> f32 { let h = textureLoad(tRock, i, 0).rg; return mix(h.r, h.g, later); }
fn rock(p: vec2f) -> f32 {
  let q = (p - ${vec(HEIGHTS.x, HEIGHTS.z)}) / ${f(HEIGHTS.texel)} - 0.5;
  let i = vec2i(floor(q)); let f = q - floor(q); let top = ${HEIGHTS.size - 1};
  if (any(q < vec2f(0.0)) || any(q > vec2f(${f(HEIGHTS.size - 1)}))) { return ${f(HEIGHTS.base)}; }
  let a = rockAt(i); let b = rockAt(min(i + vec2i(1, 0), vec2i(top)));
  let c = rockAt(min(i + vec2i(0, 1), vec2i(top))); let d = rockAt(min(i + 1, vec2i(top)));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
fn edgeZ(x: f32) -> f32 {
  for (var i = 1; i < ${EDGE.length}; i++) { if (x < EDGE[i].x) { return mix(EDGE[i - 1].y, EDGE[i].y, (x - EDGE[i - 1].x) / (EDGE[i].x - EDGE[i - 1].x)); } }
  return EDGE[${EDGE.length - 1}].y;
}
/** Along the ridge, and across it (positive on the gorge's side). */
fn ridgeFrame(p: vec2f) -> vec2f {
  var x = p.x; var d = 0.0;
  for (var i = 0; i < 4; i++) { d = (p.y - edgeZ(x)) / OUT.y; x = p.x - OUT.x * d; }
  return vec2f(x, d);
}
`;

/**
 * Lays out where the cloud is: height of its top, thickness of its stuff, heaped or veiled, and the rock below.
 * scene/sea.ts does the same sums for the pointer: change both together.
 */
export const CLOUD_PLACE = /* wgsl */ `
${PLACE_HEAD}
${SWELL}
${SEA_CAP_WGSL}
${envBlock().wgsl}
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var<uniform> env: Env;
const CLIMB = array<vec2f, ${SEA_KEYS.length}>(${SEA_KEYS.map((k) => vec(...k)).join(", ")});
/** The sea behind the ridge once it has climbed with the flight (layout.ts, seaTop). */
fn climbed(p: vec2f) -> f32 {
  var y = CLIMB[${SEA_KEYS.length - 1}].y;
  for (var i = 1; i < ${SEA_KEYS.length}; i++) { if (p.y > CLIMB[i].x) { y = mix(CLIMB[i - 1].y, CLIMB[i].y, sat((p.y - CLIMB[i - 1].x) / (CLIMB[i].x - CLIMB[i - 1].x))); break; } }
  let high = y - ${f(SEA_SHAPE.fall)} * length(max(vec2f(abs(p.x - ${f(SEA_SHAPE.x)}) - ${f(SEA_SHAPE.half)}, ${f(SEA_SHAPE.end)} - p.y), vec2f(0.0)));
  let y1 = max(high, ${f(CLOUDS.open)}) + sq(max(16.0 - abs(high - ${f(CLOUDS.open)}), 0.0) / 16.0) * 4.0;
  let cap = seaCap(env.clock.z) + 3.0;
  return min(y1, cap) - sq(max(12.0 - abs(y1 - cap), 0.0) / 12.0) * 3.0;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = BOX.xy + (vec2f(id.xy) + 0.5) / vec2f(textureDimensions(dst)) * BOX.z;
  later = seaClimb(env.clock.z);
  let ground = rock(p);
  let heave = swell(tNoise, sWrap, p);
  // The sea in front: low by the path, higher towards the sun, down again far away.
  let out = distance(p, vec2f(-60.0, -120.0));
  var top = mix(${f(CLOUDS.front)}, ${f(CLOUDS.open)}, smoothstep(-80.0, -300.0, p.x));
  top = mix(top, ${f(CLOUDS.far)}, smoothstep(420.0, 900.0, out));
  var rise = mix(0.34, 1.0, smoothstep(60.0, 420.0, out));
  // The gorge under the bridge.
  let a = vec2f(-150.0, -96.0); let b = vec2f(78.0, -168.0); let ab = b - a;
  let gorge = 1.0 - smoothstep(48.0, 140.0, distance(p, a + ab * sat(dot(p - a, ab) / dot(ab, ab))) + (textureSampleLevel(tNoise, sWrap, vec3f(p / 420.0, 0.4), 0.0).b - 0.5) * 60.0);
  // Deep down and heaped, so there is a floor to fall towards.
  top = mix(top, ${f(CLOUDS.gorge - 14)}, gorge);
  // Where the path climbs out it is thin enough to see through, and thinner towards the top of the climb.
  let lane = exp(-sq((p.x - 2.6) / 90.0)) * smoothstep(20.0, 80.0, p.y);
  top += lane * 4.0 * smoothstep(135.0, 165.0, p.y);
  var sigma = mix(0.062, mix(0.017, 0.024, smoothstep(130.0, 160.0, p.y)), lane);
  sigma = mix(sigma, 0.058, gorge);
  rise = mix(rise, 0.6, gorge);
  var heaped = mix(1.0, 0.8, gorge);

  // Behind the ridge the cloud stands high.
  let frame = ridgeFrame(p);
  let low = mix(${f(CLOUDS.behindRidge)}, ${f(CLOUDS.open)}, max(smoothstep(-190.0, -420.0, p.x), max(smoothstep(-560.0, -900.0, p.y), smoothstep(230.0, 520.0, p.x))));
  let lake = mix(low, climbed(p), later);
  let wide = mix(10.0, 110.0, max(smoothstep(-150.0, -260.0, p.x), smoothstep(90.0, 200.0, p.x)));
  let back = smoothstep(wide * 0.5, -wide * 0.5, frame.y - 2.0);
  let still = mix(1.0, 0.45, smoothstep(140.0, 20.0, abs(frame.y)));
  var y = mix(top + heave * rise, lake + heave * still * 0.5, back);
  sigma = mix(sigma, 0.062, back);

  // At the edge of the map it becomes the open sea that is made on the fly.
  let q = abs(p - BOX.xy - 0.5 * BOX.z) / (0.5 * BOX.z);
  let rim = smoothstep(0.80, 0.98, max(q.x, q.y));
  y = mix(y, ${f(CLOUDS.far)} + heave, rim); sigma = mix(sigma, 0.062, rim); heaped = mix(heaped, 1.0, rim);
  textureStore(dst, id.xy, vec4f(y, sigma, heaped, ground));
}
`;

/** Second look at that map: how steep the top is, how much sky it sees, how near rock is, and the steepest line of sight up to any cloud around. */
export const CLOUD_SURVEY = /* wgsl */ `
${COMMON}
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var dst2: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2i(textureDimensions(src)); let at = vec2i(id.xy);
  let CELL = ${f(CLOUD_BOX.size)} / f32(size.x);
  let m = textureLoad(src, at, 0);
  var steep = 0.0; var stone = 0.0; var open = 0.0; var cone = 0.05;
  for (var k = 0; k < 12; k++) {
    let a = f32(k) * 0.5235988 + 0.2; let dir = vec2f(cos(a), sin(a));
    var h = 0.0;
    for (var i = 1; i <= 9; i++) {
      let r = 3.0 * pow(1.62, f32(i)) / CELL;
      let n = textureLoad(src, clamp(at + vec2i(dir * r), vec2i(0), size - 1), 0);
      if (i <= 2) { steep = max(steep, abs(n.x - m.x) / (r * CELL)); }
      if (i <= 3) { stone += smoothstep(0.0, 5.0, n.w - m.x) / 36.0; }
      h = max(h, (max(n.x, n.w) - m.x) / (r * CELL));
      cone = max(cone, (n.x - m.x) / (r * CELL));
    }
    open += 1.0 / (1.0 + h * h) / 12.0;
  }
  // Cloud keeps a little off the rock.
  textureStore(dst, at, vec4f(m.x - stone * 5.0, 1.0 / sqrt(1.0 + steep * steep), m.y, m.w));
  textureStore(dst2, at, vec4f(open, stone, m.z, ceil(sqrt(cone / 9.0) * 255.0 + 0.5) / 255.0));
}
`;

/**
 * How high one has to stand to see the sun, over rock (r) and over cloud (g). Each round doubles how far
 * towards the sun it has looked, so ten rounds see four kilometres without missing a peak.
 */
export const SUN_REACH = /* wgsl */ `
${COMMON}
${envBlock().wgsl}
@group(0) @binding(0) var<uniform> env: Env;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var s: sampler;
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var<uniform> job: vec4f; // step in metres (0 = first round)
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / vec2f(textureDimensions(dst));
  let here = textureSampleLevel(src, s, uv, 0.0);
  if (job.x <= 0.0) { textureStore(dst, id.xy, vec4f(here.w, here.x, 0.0, 0.0)); return; }
  let flat = max(length(env.sunDir.xz), 1e-3);
  let there = uv + env.sunDir.xz / flat * job.x / ${f(CLOUD_BOX.size)};
  var far = vec2f(-1e4);
  if (all(there > vec2f(0.0)) && all(there < vec2f(1.0))) { far = textureSampleLevel(src, s, there, 0.0).rg - job.x * env.sunDir.y / flat; }
  textureStore(dst, id.xy, vec4f(max(here.rg, far), 0.0, 0.0));
}
`;

/** Bindings of group 1 in every pass that looks into the clouds. */
export const CLOUD_BINDINGS = /* wgsl */ `
@group(1) @binding(0) var tTop: texture_2d<f32>;
@group(1) @binding(1) var tOpen: texture_2d<f32>;
@group(1) @binding(2) var tDents: texture_2d<f32>;
@group(1) @binding(3) var tNoise: texture_3d<f32>;
@group(1) @binding(4) var tReach: texture_2d<f32>;
@group(1) @binding(5) var tSkyView: texture_2d<f32>;
@group(1) @binding(6) var sWrap: sampler;
@group(1) @binding(7) var sClamp: sampler;
@group(1) @binding(8) var tGlow: texture_2d<f32>;
`;

/**
 * The cloud itself: how thick it is at a point and how it is lit there. `dented`: with the marks of the visitor's hand. The
 * march has a second make without them for the time nobody touches the cloud: a ray asks for its top hundreds of times, and
 * only to ask whether there is a mark cost a tenth of a millisecond.
 */
const cloud = (dented: boolean) => /* wgsl */ `
${SEA_CAP_WGSL}
${SWELL}
${SUN_LOOKUP}
${DENT_AT}
const BOX = ${vec(CLOUD_BOX.x, CLOUD_BOX.z, CLOUD_BOX.size)};
/** The detail can lift the surface this much, and stops mattering this far below it. */
const LIFT = 7.5;
const CORE = 17.0;
/** Highest cloud anywhere, lift included. */
fn ceilingNow() -> f32 { return max(${f(CLOUDS.behindRidge + 14)}, (seaCap(env.clock.z) + 26.0) * seaClimb(env.clock.z)); }

/** \`tilt\` turns height below the top into depth below the slope; \`cone\` is how fast cloud may rise around here;
 * \`sunk\` and \`along\` what the visitor's hand has done to it: metres it has sunk, and how far its lumps were carried. */
struct Top { y: f32, tilt: f32, sigma: f32, rock: f32, open: f32, stone: f32, heaped: f32, cone: f32${dented ? ", sunk: f32, along: vec2f" : ""} }
${
  dented
    ? /* wgsl */ `
fn topAt(p: vec2f) -> Top {
  var m = topAtRest(p);
  if (env.touched.z > 0.0) {
    let d = textureSampleLevel(tDents, sClamp, dentUv(p), 0.0);
    m.y -= d.x; m.sunk = d.x; m.cone = max(m.cone, d.y); m.along = d.zw;
    // A hollow sees less of the sky, a crest more.
    m.open *= 1.0 - 0.035 * clamp(d.x, -5.0, 14.0);
  }
  return m;
}`
    : ""
}
fn ${dented ? "topAtRest" : "topAt"}(p: vec2f) -> Top {
  let uv = (p - BOX.xy) / BOX.z;
  if (any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { return Top(${f(CLOUDS.far)} + swell(tNoise, sWrap, p) + env.cloud.x, 0.96, 0.062, -300.0, 1.0, 0.0, 1.0, 0.18${dented ? ", 0.0, vec2f(0.0)" : ""}); }
  let a = textureSampleLevel(tTop, sClamp, uv, 0.0);
  let b = textureSampleLevel(tOpen, sClamp, uv, 0.0);
  return Top(a.x + env.cloud.x, a.y, a.z, a.w, b.r, b.g, b.b, b.a * b.a * 9.0${dented ? ", 0.0, vec2f(0.0)" : ""});
}
/** Metres below the smooth top, square to its slope. Above it a steep slope counts less, or puffs would climb walls. */
fn depthIn(p: vec3f, m: Top) -> f32 {
  let h = m.y - p.y;
  return h * select(m.tilt, max(m.tilt, 0.6), h < 0.0);
}
/** Metres under the lumpy surface, below 0 outside it, and how much stuff there is in this bank. \`wide\` is the size in metres of the smallest detail worth reading. */
fn deepAt(p: vec3f, m: Top, wide: f32) -> vec2f {
  let d = depthIn(p, m);
  if (d < -LIFT || d > CORE) { return vec2f(d, 1.0); }
  let t = env.clock.x;
  let lod = log2(max(wide, 0.5));
  // Turned, and slid along with the slow heave of the sea, so the tile never lines up with itself.
  // Where a hand has pressed it down the lumps go down with it.
  let g = p + vec3f(0.75, 0.0, 0.45) * t * env.cloud.w${dented ? " + vec3f(-m.along.x, m.sunk, -m.along.y)" : ""}; let high = m.y${dented ? " + m.sunk" : ""};
  let q = vec3f(g.x * 0.79 + g.z * 0.61, g.y + high * 2.6, g.z * 0.79 - g.x * 0.61);
  let a = textureSampleLevel(tNoise, sWrap, q / 132.0, lod);
  let b = textureSampleLevel(tNoise, sWrap, (vec3f(g.x * 0.94 - g.z * 0.34, g.y + high * 1.3, g.z * 0.94 + g.x * 0.34) + vec3f(0.35, -0.22, 0.2) * t * env.cloud.w) / 37.0 + 0.37, lod + 1.8);
  let heap = (a.r - 0.5) * 17.0 + (b.g - 0.5) * 6.0;
  let veil = (a.b - 0.5) * 20.0 + (b.a - 0.5) * 5.0;
  var lift = mix(veil, heap, m.heaped);
  // Where it is thin enough to look into, it hangs in banks with gaps between.
  let bank = mix(1.0, 0.06 + 2.9 * smoothstep(0.40, 0.68, a.b * 0.72 + b.b * 0.28), smoothstep(0.050, 0.032, m.sigma));
  if (wide < 1.4) { lift += (textureSampleLevel(tNoise, sWrap, (p + vec3f(0.5, -0.3, 0.3) * t) / 13.0, max(lod + 3.2, 0.0)).g - 0.5) * 4.2 * smoothstep(1.4, 0.7, wide); }
  return vec2f(d + clamp(lift * env.cloud.z, -14.0, LIFT), bank);
}
/** Extinction per metre, and metres under the cloud's real, lumpy surface. */
struct Puff { sigma: f32, deep: f32 }
fn puffAt(p: vec3f, m: Top, wide: f32) -> Puff {
  let v = deepAt(p, m, wide);
  return Puff(m.sigma * v.y * env.cloud.y * smoothstep(0.0, mix(7.0, 3.6, m.heaped), v.x), max(v.x, 0.0));
}
fn cloudAt(p: vec3f, m: Top, wide: f32) -> f32 { return puffAt(p, m, wide).sigma; }

fn lobe(c: f32, g: f32) -> f32 { let k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (4.0 * PI * k * sqrt(k)); }
/** What the droplets do with sunlight from this angle: strong forward, some back, after one, two and three bounces. */
struct Glow { one: f32, two: f32, three: f32 }
fn glowAt(c: f32) -> Glow {
  return Glow(mix(lobe(c, 0.8), lobe(c, -0.2), 0.35), mix(lobe(c, 0.4), lobe(c, -0.1), 0.35) * 0.5, mix(lobe(c, 0.2), lobe(c, -0.05), 0.35) * 0.25);
}
/** Light sent to the eye per metre and unit of extinction. \`shadow\` is what nearby things leave of the sun. */
fn cloudLight(p: vec3f, m: Top, deep: f32, glow: Glow, wide: f32, dome: Dome, shadow: f32) -> vec3f {
  let l = env.sunDir.xyz;
  var light = vec3f(0.0);
  if (env.sunLight.g > 1e-5) {
    // The next thirty metres towards the sun in two looks, the rest from the map.
    let p1 = p + l * 7.0; let p2 = p + l * 22.0; let p3 = p + l * 38.0;
${dented ? "    let m2 = topAt(p2.xz);" : ""}
    var tau = cloudAt(p1, topAt(p1.xz), wide * 2.0) * 14.0 + cloudAt(p2, ${dented ? "m2" : "topAt(p2.xz)"}, wide * 4.0) * 20.0;
    // That map does not know of dents: it is asked as deep under the sea as it lay before.
    let far = sunReach(tReach, sClamp, p3${dented ? " + vec3f(0.0, max(m2.sunk, 0.0), 0.0)" : ""});
    tau -= log(max(far.y, 1e-4));
    // Light that has bounced a few times also gets round the shoulder of the rock.
    let round = max(far.x, far.z);
    let edge = mix(far.x, far.w, seaClimb(env.clock.z));
    light = env.sunLight.rgb * shadow * 1.14 * (edge * glow.one * exp(-tau) + mix(edge, round, 0.5) * glow.two * exp(-tau * 0.5) + round * glow.three * exp(-tau * 0.25));
  }
  // Less skylight the deeper and the more hemmed in.
  // One look towards the bright side of the sky gives the shaded side its round shapes.
  let ps = p + vec3f(env.day.x * 0.7, 0.75, env.day.z * 0.7) * 9.0;
  let hemmed = cloudAt(ps, topAt(ps.xz), wide * 2.5) * 17.0;
  let open = m.open * mix(0.10, 1.0, 0.35 * exp(-min(deep * m.sigma, 3.0) * 0.8) + 0.65 * exp(-hemmed));
  let sky = mix(dome.back, dome.ahead, 0.62 * exp(-deep * m.sigma * 2.5));
  return light + sky * open;
}
/** Skylight on its way through cloud to the eye: sent back from thick cloud, or let through by thin. */
struct Dome { back: vec3f, ahead: vec3f }
fn skyInCloud(toward: vec3f) -> Dome {
  let above = textureSampleLevel(tGlow, sClamp, vec2f(0.5, 0.97), 0.0).rgb;
  let behind = textureSampleLevel(tGlow, sClamp, skyViewUv(normalize(vec3f(-toward.x, 0.4, -toward.z)), env.day.xyz, 64.0), 0.0).rgb;
  let ahead = textureSampleLevel(tGlow, sClamp, skyViewUv(normalize(vec3f(toward.x, max(toward.y, 0.0) + 0.12, toward.z)), env.day.xyz, 64.0), 0.0).rgb;
  return Dome(mix(above, behind, 0.4) * 1.12, ahead * 0.95);
}
`;

export const cloudHead = (dented: boolean) => /* wgsl */ `
${SCREEN_HEAD}
${CLOUD_BINDINGS}
${SKY_VIEW}
${cloud(dented)}
/** Way out through a point of the picture without the temporal pass's shift; its length is 1 along the view. */
fn wayOut(uv: vec2f) -> vec3f {
  let q = (uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0)) / view.proj.xy;
  return vec3f(view.view[0].x, view.view[1].x, view.view[2].x) * q.x + vec3f(view.view[0].y, view.view[1].y, view.view[2].y) * q.y + view.forward.xyz;
}
`;
export const CLOUD_HEAD = cloudHead(true);
