import { CLOUD_HEAD, cloudHead } from "./clouds";
import { POUR, POUR_LEFT } from "./pour";
import { FULLSCREEN, SCREEN_HEAD } from "../light";
import { breathWgsl } from "../breath";
import { BREATH_S, touchWgsl } from "../touch";
import { ATMOSPHERE, SKY, STARS } from "./atmosphere";
import { HEAPS } from "./heaps";

/**
 * The froxel grid: a stack of slices shaped to the view, each a tenth deeper than the last. It holds the mist,
 * the far haze and, up to HAND, the cloud itself, so a leaf inside mist is right at its own depth.
 */
const GRID = /* wgsl */ `
const Z0 = 0.5;
const REACH = 18000.0;
/** The slice where the grid passes the cloud on to the march. */
const HAND = 0.5833333;
/** The finest lumps of the falling cloud reach this far beyond what its box holds, metres. */
const EDGE = 3.0;
fn sliceZ(k: f32) -> f32 { return Z0 * pow(REACH, k); }
fn handZ() -> f32 { return sliceZ(HAND); }
`;
const JOB = /* wgsl */ `
/**
 * which pixel of each 2 x 2 is traced now (xy), picture pixels per cloud pixel, how much of the past to keep. Of the two rings of
 * heaped clouds: seconds since each was drawn, the part of the newer one. drawn: pixels drawn for one of the finished picture
 */
struct Job { turn: vec2f, div: f32, keep: f32, steps: f32, grain: f32, heapsAge: vec2f, heapsNew: f32, drawn: f32 }
`;

export const MIST_FILL = /* wgsl */ `
${CLOUD_HEAD}
${POUR}
${POUR_LEFT}
${GRID}
${JOB}
@group(0) @binding(2) var<uniform> job: Job;
@group(0) @binding(3) var dst: texture_storage_3d<rgba16float, write>;
@group(0) @binding(4) var tLast: texture_3d<f32>;
@group(0) @binding(5) var tShadow: texture_depth_2d_array;
@group(0) @binding(6) var sShadow: sampler_comparison;
struct Lamp { pos: vec3f, reach: f32, color: vec3f, size: f32 }
/** Nearest first. */
@group(0) @binding(7) var<storage, read> lamps: array<Lamp>;
/** The pointer's breath (wgsl/breath.ts): how far what floats is carried off. */
@group(0) @binding(8) var tBreath: texture_2d<f32>;
${touchWgsl("env")}
${breathWgsl("env")}
/** How far the visitor's hand or the wave of a tap has parted the mist at p, 0 to 1. */
fn parted(p: vec3f) -> f32 {
  var k = 0.0;
  if (env.touched.x > 0.0) { let on = handOn(p, env.handMap); k = length(textureSampleLevel(tBreath, sClamp, on.xy, 0.0).xy) * on.z * 1.5; }
  for (var i = i32(env.touched.x); i < touchCount(); i++) {
    let v = touchAt(i, p, env.clock.x);
    if (v.w > 0.0) { k += sat(length(v.xyz) / 3.5) * smoothstep(0.0, 0.3, v.w) * (1.0 - smoothstep(0.4, ${BREATH_S.toFixed(1)}, v.w)); }
  }
  return min(k, 1.0);
}
fn sunAt(p: vec3f, z: f32) -> f32 {
  var c = 0u;
  for (; c < 4u; c++) { if (z * 1.12 < env.shadowInfo[c].w) { break; } }
  for (; c < 4u; c++) {
    let q = env.shadowMatrix[c] * vec4f(p, 1.0);
    let uv = q.xy * vec2f(0.5, -0.5) + 0.5;
    if (all(uv > vec2f(0.0)) && all(uv < vec2f(1.0))) { return sunTap(tShadow, sShadow, uv, c, q.z + 0.6 / env.shadowInfo[c].y, env.counts); }
  }
  return 1.0;
}
@compute @workgroup_size(8, 8, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec3f(textureDimensions(dst));
  if (any(vec3f(id) >= size)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / size.xy;
  let way = wayOut(uv);
  let jitter = ign(vec2f(id.xy) + f32(id.z) * vec2f(7.0, 3.0), u32(env.clock.y));
  let z = sliceZ((f32(id.z) + jitter) / size.z);
  let p = view.eye.xyz + way * z;
  let d = normalize(way);
  let m = topAt(p.xz);
  let c = dot(d, env.sunDir.xyz);
  var shadow = 1.0;
  if (env.sunLight.g > 1e-5) { shadow = sunAt(p, z); }
  let reach = sunReach(tReach, sClamp, p);
  let vis = shadow * reach.y * select(1.0, reach.x, z > 260.0);
  let dome = skyInCloud(d);

  // Mist breathed off the cloud: thick by its surface, thinner above, in slow banks. It is the distance that fills with it, not the air at hand.
  let drift = p + env.wind.xyx * vec3f(1.0, 0.0, 1.0) * env.clock.x * 0.5;
  let bank = textureSampleLevel(tNoise, sWrap, drift / vec3f(61.0, 34.0, 61.0), 1.5).b * 0.45 + textureSampleLevel(tNoise, sWrap, drift.zyx / vec3f(210.0, 96.0, 210.0) + 0.3, 0.5).b * 0.55;
  let over = max(p.y - max(m.y, env.haze.y), 0.0);
  var mist = env.haze.x * exp(-over * env.haze.z) * (0.10 + 2.7 * smoothstep(0.38, 0.68, bank)) * mix(0.12, 1.0, smoothstep(12.0, 150.0, z)) * smoothstep(1200.0, 300.0, z);
  if (env.touched.x + env.touched.y > 0.0) { mist *= 1.0 - 0.65 * parted(p); }
  let far = env.haze.w * exp(-max(p.y - 22.0, 0.0) / 420.0);
  // Peaks and cloud beyond the picture break the low sun into shafts.
  let side = normalize(vec3f(-env.sunDir.z, 0.0, env.sunDir.x)); let top = cross(env.sunDir.xyz, side);
  let comb = textureSampleLevel(tNoise, sWrap, vec3f(dot(p, side) / 120.0, dot(p, top) / 58.0, 0.62 + env.clock.x * 0.0006), 0.6).b;
  let shaft = mix(1.0, 0.08 + 1.6 * smoothstep(0.42, 0.62, comb), smoothstep(0.5, 0.2, env.sunDir.y));
  // Light that has crossed so much air has lost some of its colour.
  let pale = mix(vec3f(luma(env.sunLight.rgb)), env.sunLight.rgb, 0.62);
  var light = mist * (pale * vis * shaft * (0.78 * lobe(c, 0.7) + 0.22 * lobe(c, -0.15)) + mix(dome.back, dome.ahead, 0.5) * 0.55 * m.open);
  // Distance takes on the colour of the horizon behind it, darker where a mountain keeps the sun out.
  let rim = textureSampleLevel(tSkyView, sClamp, skyViewUv(normalize(vec3f(d.x, 0.05, d.z)), env.day.xyz, 192.0), 0.0).rgb;
  light += far * rim * mix(0.45, 1.0, vis);
  var sigma = mist + far;
  if (f32(id.z) + 0.5 < HAND * size.z) {
    let wide = max(z * 0.0065, z * (pow(REACH, 1.0 / size.z) - 1.0) * 0.25);
    var s = puffAt(p, m, wide);
    // The falling cloud is drawn finer than this grid, by the march.
    s.sigma *= 1.0 - pourShare(toPour(p)) * pourLeft();
    if (s.sigma > 1e-5) { light += s.sigma * cloudLight(p, m, s.deep, glowAt(c), wide, dome, shadow); sigma += s.sigma; }
  }
  // Halos around the nearest lanterns, far stronger than droplets would make them: that is what the eye remembers.
  if (z < 90.0) {
    let own = 0.4 + sq(z * 0.008);
    for (var i = 0u; i < min(u32(env.counts.x), 10u); i++) {
      let o = lamps[i].pos - p; let d2 = dot(o, o);
      let r2 = sq(lamps[i].reach * 1.6);
      if (d2 < r2) { light += (sigma + 0.003) * 0.18 * lamps[i].color * sq(1.0 - d2 / r2) / (d2 + own); }
    }
  }
  var now = vec4f(light, sigma);
  // The same place a frame ago.
  let still = view.eye.xyz + way * sliceZ((f32(id.z) + 0.5) / size.z);
  let old = view.prevViewProj * vec4f(still, 1.0);
  let q = old.xy / old.w * vec2f(0.5, -0.5) + 0.5;
  if (job.keep > 0.0 && old.w > Z0 && all(q > vec2f(0.0)) && all(q < vec2f(1.0))) {
    let k = log(old.w / Z0) / log(REACH);
    let past = textureSampleLevel(tLast, sClamp, vec3f(q, k), 0.0);
    // Every reading between the cells spreads the haze a little. In fast flight that adds up to a veil in front of
    // everything, which lifts when the flight stops: so the past counts less the more cells it has moved.
    let cells = length((vec3f(q, k) - vec3f(uv, (f32(id.z) + 0.5) / size.z)) * size);
    now = mix(now, past, job.keep * mix(1.0, 0.45, sat(cells * 0.8)));
  }
  textureStore(dst, id, now);
}
`;

/** Adds the slices up from the eye outwards: light gathered, and what is left of whatever lies behind. */
export const MIST_SUM = /* wgsl */ `
${SCREEN_HEAD}
${GRID}
@group(0) @binding(2) var src: texture_3d<f32>;
@group(0) @binding(3) var dst: texture_storage_3d<rgba16float, write>;
/** A cell and its eight neighbours, weighed 1 2 1 each way: every cell was read at a depth of its own (the dice), and in flight
 * too little of the past is left to even that out. Alone, the cells stand on the cloud as a pattern of dots. */
fn even(at: vec2i, k: i32, top: vec2i) -> vec4f {
  var sum = vec4f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    sum += textureLoad(src, vec3i(clamp(at + vec2i(x, y), vec2i(0), top), k), 0) * f32((2 - abs(x)) * (2 - abs(y)));
  } }
  return sum / 16.0;
}
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(src);
  if (any(id.xy >= size.xy)) { return; }
  let q = ((vec2f(id.xy) + 0.5) / vec2f(size.xy) * 2.0 - 1.0) / view.proj.xy;
  let slant = length(vec3f(q, 1.0));
  var through = 1.0; var light = vec3f(0.0); var z = 0.0;
  for (var k = 0u; k < size.z; k++) {
    let v = even(vec2i(id.xy), i32(k), vec2i(size.xy) - 1);
    let next = sliceZ(f32(k + 1u) / f32(size.z));
    let step = exp(-v.a * (next - z) * slant);
    z = next;
    light += through * v.rgb * (1.0 - step) / max(v.a, 1e-7);
    through *= step;
    textureStore(dst, vec3u(id.xy, k), vec4f(light, through));
  }
}
`;

/** Looks into the cloud beyond the grid, one pixel of four each frame. `dented`: see clouds.ts. */
export const cloudMarch = (dented: boolean) => /* wgsl */ `
${cloudHead(dented)}
${POUR}
${POUR_LEFT}
${GRID}
${JOB}
@group(0) @binding(2) var<uniform> job: Job;
@group(0) @binding(3) var tDepth: texture_depth_2d;
@group(0) @binding(4) var dst: texture_storage_2d<rgba16float, write>;
/** mean distance of the cloud, distance the ray was allowed to go */
@group(0) @binding(5) var dstAt: texture_storage_2d<rgba32float, write>;
@group(0) @binding(6) var tPour: texture_3d<f32>;
@group(0) @binding(7) var tPourLight: texture_3d<f32>;
/** Light sent to the eye from inside the pour, per metre and unit of extinction. */
fn pourGlow(p: vec3f, lit: vec3f, glow: Glow, dome: Dome) -> vec3f {
  // Rock and lake may shade it; what has bounced about in the bright crest still seeps down behind.
  let far = sunReach(tReach, sClamp, p + env.sunDir.xyz * 6.0 + vec3f(0.0, 2.0, 0.0));
  let k = lit.r; let lake = sqrt(far.y);
  let sun = far.x * far.y * glow.one * sq(sq(k)) + mix(far.x, far.z, 0.5) * lake * glow.two * k * k + far.z * sqrt(lake) * glow.three * k;
  // Between its walls the gorge sees less and less sky.
  let deep = mix(0.4, 1.0, smoothstep(-35.0, 50.0, p.y));
  return env.sunLight.rgb * 1.7 * sun + deep * (mix(dome.back, vec3f(luma(dome.back)), 0.5) * (0.05 + 1.1 * pow(lit.g, 1.5)) + dome.ahead * 0.6 * pow(lit.b, 1.35));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(dst));
  if (any(vec2f(id.xy) >= size)) { return; }
  let texel = vec2f(id.xy) * 2.0 + job.turn;
  let corner = vec2i(texel * job.div); let last = vec2i(view.size.xy) - 1; let o = i32(job.div) - 1;
  let deep = min(min(textureLoad(tDepth, min(corner, last), 0), textureLoad(tDepth, min(corner + vec2i(o, 0), last), 0)),
                 min(textureLoad(tDepth, min(corner + vec2i(0, o), last), 0), textureLoad(tDepth, min(corner + o, last), 0)));
  let way = wayOut((texel + 0.5) * job.div * view.size.zw);
  let slant = length(way); let d = way / slant; let eye = view.eye.xyz;
  let limit = min(view.forward.w / max(deep, 1e-7) * slant, 20000.0);
  let hand = handZ() * slant;
  var t = hand; var end = min(limit, 15000.0);
  let ceiling = ceilingNow();
  if (d.y > 0.0) { end = min(end, max(ceiling - eye.y, 0.0) / d.y); }
  else if (eye.y > ceiling) { t = max(t, (ceiling - eye.y) / d.y); }
  // The box of the falling cloud is walked finely, also where it reaches into the grid's own range.
  let q0 = toPour(eye); let dq = turnToPour(d);
  var box = pourSpan(q0, dq);
  box.y = select(-1.0, min(box.y, limit), pourLeft() > 0.0);
  if (box.x < box.y) { t = min(t, box.x); end = max(end, box.y); }
  let jitter = ign(texel, u32(env.clock.y));
  let glow = glowAt(dot(d, env.sunDir.xyz));
  let dome = skyInCloud(d);
  let run = max(length(d.xz), 1e-3);
  let falls = pourLeft();
  var through = 1.0; var light = vec3f(0.0); var mid = 0.0; var weight = 0.0; var start = -1.0;
  let steps = i32(job.steps) + select(0, 40, box.x < box.y);
  for (var i = 0; i < steps; i++) {
    if (t >= end || through < 0.008) { break; }
    let inBox = t >= box.x && t < box.y;
    if (!inBox && t < hand) { t = select(hand, box.x, t < box.x); continue; }
    var ds = 0.0; var ts = 0.0; var sigma = 0.0; var sent = vec3f(0.0); var sea = !inBox;
    if (inBox) {
      let here = textureSampleLevel(tPour, sClamp, (q0 + dq * t - P_LOW) / P_SIZE, 0.0).x;
      // On the flanks of a fall the cloud is up to three times nearer than the number says. A ray that jumps in too deep
      // misses the lit skin, and the edges of such jumps show as contour lines.
      if (here < -EDGE) { t += max((-here - EDGE) * 0.3, 0.7); continue; }
      ds = min(max(1.0, t * job.grain * 0.5) * (1.0 + smoothstep(4.0, 14.0, here)), end - t);
      ts = t + jitter * ds;
      let r = q0 + dq * ts;
      // Near the walls of the box some steps see the sea as it is outside, so there is no seam.
      sea = fract(jitter * 7.31 + f32(i) * 0.618) > pourShare(r) * falls;
      if (!sea) {
        let at = (r - P_LOW) / P_SIZE; let clock = env.clock.x * env.cloud.w;
        var v = textureSampleLevel(tPour, sClamp, at, 0.0).xy;
        let w = unrolled(r); let thin = sat(1.0 - v.y * 6.0);
        let fine = textureSampleLevel(tNoise, sWrap, vec3f(w.x, w.y - clock * 5.0, w.z - clock * 0.8) / 17.0, max(log2(ts * 0.0165), 0.0));
        // A second, small layer keeps the billows as sharp as the rock beside them.
        let small = textureSampleLevel(tNoise, sWrap, vec3f(w.x, w.y - clock * 5.6, w.z - clock * 1.1) / 5.7 + 0.37, max(log2(ts * 0.05), 0.0));
        let big = mix(fine.g, fine.a, thin * 0.6) - 0.5; let edge = mix(small.g, small.a, thin * 0.6) - 0.5;
        v.x += big * mix(6.4, 7.0, thin) + edge * mix(2.6, 3.4, thin) - 0.5;
        sigma = pourSigma(v);
        if (sigma > 1e-4) {
          sent = pourGlow(outOfPour(r), exp(-textureSampleLevel(tPourLight, sClamp, at, 0.0).rgb), glow, dome);
          // The folds between the billows see less sky than their heads.
          sent *= mix(1.0, mix(0.52, 1.24, smoothstep(-0.17, 0.15, big * 0.7 + edge * 0.45)), 1.0 - 0.5 * thin);
        }
      }
      t += ds;
      if (sea && ts < hand) { continue; }
    } else {
      let p = eye + d * t;
      let m = topAt(p.xz);
      let above = p.y - m.y; let depth = depthIn(p, m);
      if (depth < -LIFT) {
        // Clear air: as far as the steepest cloud around allows.
        let next = t + max((above - LIFT) / max(m.cone * run - d.y, 0.02) * 0.85, 1.5 + t * 0.004);
        t = select(next, min(next, box.x + 0.01), t < box.x && box.x < box.y);
        continue;
      }
      ds = min(max(2.2, t * job.grain) * (1.0 + smoothstep(CORE, CORE * 2.5, depth)), end - t);
      ts = t + jitter * ds;
      t += ds;
    }
    if (sea) {
      let q = eye + d * ts;
      let n = topAt(q.xz);
      let wide = ts * 0.0022;
      let s = puffAt(q, n, wide);
      sigma = s.sigma;
      if (sigma > 1e-4) { sent = cloudLight(q, n, s.deep, glow, wide, dome, 1.0); }
    }
    if (sigma > 1e-4) {
      let cut = exp(-sigma * ds);
      let part = through * (1.0 - cut);
      light += part * sent;
      mid += ts * part; weight += part;
      through *= cut;
      if (start < 0.0 && through < 0.97) { start = ts; }
    }
  }
  // A ray along the brow of the sea uses up its steps there. What is left of it falls on the sea beyond.
  if (through >= 0.008 && t < end && d.y < 0.0) {
    var hit = t;
    for (var i = 0; i < 6; i++) { hit = mix(hit, max((topAt((eye + d * hit).xz).y - 4.0 - eye.y) / d.y, t), 0.75); }
    if (hit < end) {
      let q = eye + d * hit; let n = topAt(q.xz); let wide = hit * 0.0022;
      light += through * cloudLight(q, n, puffAt(q, n, wide).deep, glow, wide, dome, 1.0);
      mid += hit * through; weight += through; through = 0.0;
      if (start < 0.0) { start = hit; }
    }
  }
  if (through < 0.008) { through = 0.0; }
  textureStore(dst, id.xy, vec4f(light, through));
  let middle = select(limit, mid / max(weight, 1e-6), weight > 1e-4);
  // Middle of the cloud, end of the ray, first cloud met.
  textureStore(dstAt, id.xy, vec4f(middle, limit, select(start, middle, start < 0.0), 0.0));
}
`;

/** Puts the traced quarter together with the last frames. */
export const CLOUD_RESOLVE = /* wgsl */ `
${CLOUD_HEAD}
${JOB}
@group(0) @binding(2) var<uniform> job: Job;
@group(0) @binding(3) var tNow: texture_2d<f32>;
@group(0) @binding(4) var tNowAt: texture_2d<f32>;
@group(0) @binding(5) var tPast: texture_2d<f32>;
@group(0) @binding(6) var tPastAt: texture_2d<f32>;
@group(0) @binding(7) var tDepth: texture_depth_2d;
@group(0) @binding(8) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(9) var dstAt: texture_storage_2d<rgba32float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(dst));
  if (any(vec2f(id.xy) >= size)) { return; }
  let uv = (vec2f(id.xy) + 0.5) * job.div * view.size.zw;
  let top = vec2i(textureDimensions(tNow)) - 1;
  let near = clamp(vec2i(id.xy / 2u), vec2i(0), top);
  let traced = all(vec2f(id.xy % 2u) == job.turn);
  let corner = vec2i(vec2f(id.xy) * job.div); let last = vec2i(view.size.xy) - 1; let o = i32(job.div) - 1;
  let deep = min(min(textureLoad(tDepth, min(corner, last), 0), textureLoad(tDepth, min(corner + vec2i(o, 0), last), 0)),
                 min(textureLoad(tDepth, min(corner + vec2i(0, o), last), 0), textureLoad(tDepth, min(corner + o, last), 0)));
  let way = wayOut(uv); let slant = length(way);
  let limit = min(view.forward.w / max(deep, 1e-7) * slant, 20000.0);

  // What was traced around here, leaving out rays that stopped at something else.
  let spot = (vec2f(id.xy) - job.turn) * 0.5;
  var m1 = vec4f(0.0); var m2 = vec4f(0.0); var n = 0.0; var now = vec4f(0.0); var w = 0.0; var at = 0.0; var closest = 1e9; var ends = 0.0; var first = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let q = clamp(near + vec2i(x, y), vec2i(0), top);
    let c = textureLoad(tNow, q, 0); let a = textureLoad(tNowAt, q, 0).xyz;
    let same = select(0.02, 1.0, abs(a.y - limit) < limit * 0.12 + 2.0 || (a.x < min(a.y, limit) * 0.97 && c.a < 0.02));
    let r = vec2f(q) - spot;
    let k = exp(-dot(r, r) * 2.2) * same;
    now += c * k; at += a.x * k; ends += a.y * k; first += a.z * k; w += k;
    m1 += c * same; m2 += c * c * same; n += same;
    if (c.a < 0.98) { closest = min(closest, a.x); }
  } }
  now /= w; at /= w; ends /= w; first /= w;
  // The mean of the rays around, and the one ray of this very pixel if it had one. With no past to steady it, one ray is grain.
  let around = now;
  if (traced) { now = textureLoad(tNow, near, 0); let a = textureLoad(tNowAt, near, 0); at = a.x; first = a.z; }
  let mean = m1 / n; let dev = sqrt(max(m2 / n - mean * mean, vec4f(0.0)));
  var out = around;
  if (closest > 1e8) { closest = min(limit, 15000.0); }
  let old = view.prevViewProj * vec4f(view.eye.xyz + way / slant * mix(at, closest, 0.5), 1.0);
  let back = old.xy / old.w * vec2f(0.5, -0.5) + 0.5;
  if (job.keep > 0.0 && old.w > 0.0 && all(back > vec2f(0.0)) && all(back < vec2f(1.0))) {
    let past = textureSampleLevel(tPast, sClamp, back, 0.0);
    let pastAt = textureLoad(tPastAt, vec2i(back * size), 0).y;
    var fresh = select(0.05, 0.30, traced);
    // A needle one frame, the gap beside it the next: what was seen through the gap says nothing about the air in front
    // of the needle. Half remembered, it lay over whole crowns like frost.
    let ends_now = select(ends, limit, traced || n > 0.9);
    if (abs(pastAt - ends_now) > ends_now * 0.12 + 2.0) { fresh = 1.0; now = around; }
    // In a rush every pixel leans on its neighbours alike, or the traced ones stand out as a pattern of dots.
    let rush = smoothstep(5.0, 30.0, length((back - uv) * size));
    fresh = max(fresh, 0.45 * rush); now = mix(now, around, rush);
    out = mix(clamp(past, mean - dev * 1.7 - 0.004, mean + dev * 1.7 + 0.004), now, fresh);
  }
  textureStore(dst, id.xy, max(out, vec4f(0.0)));
  // With no ray that ended about here, say where they did end: the overlay then works out the part in front.
  textureStore(dstAt, id.xy, vec4f(at, select(ends, limit, traced || n > 0.9), first, 0.0));
}
`;

/** Sky behind, clouds and mist in front, over the lit picture. */
export const COMPOSE = /* wgsl */ `
${CLOUD_HEAD}
${FULLSCREEN}
${GRID}
${JOB}
${ATMOSPHERE}
@group(0) @binding(2) var<uniform> job: Job;
@group(0) @binding(3) var tDepth: texture_depth_2d;
@group(0) @binding(4) var tMist: texture_3d<f32>;
@group(0) @binding(5) var tCloud: texture_2d<f32>;
@group(0) @binding(6) var tCloudAt: texture_2d<f32>;
@group(0) @binding(7) var tAir: texture_2d<f32>;
@group(0) @binding(8) var tMoon: texture_2d<f32>;
@group(0) @binding(9) var tHeapsOld: texture_2d<f32>;
@group(0) @binding(10) var tHeapsNew: texture_2d<f32>;
${SKY}
${STARS}
${HEAPS}
/** The twelve cells around the middle four of a block of 4 x 4, as x + 4 y. */
const RING = array<u32, 12>(1u, 2u, 4u, 8u, 7u, 11u, 13u, 14u, 0u, 3u, 12u, 15u);
fn mistAt(uv: vec2f, z: f32) -> vec4f {
  let n = f32(textureDimensions(tMist).z);
  let k = log(max(z, Z0) / Z0) / log(REACH) - 0.5 / n;
  let v = textureSampleLevel(tMist, sClamp, vec3f(uv, k), 0.0);
  // Before the first slice there is next to nothing.
  return mix(vec4f(0.0, 0.0, 0.0, 1.0), v, sat(z / Z0));
}
/**
 * The air a rock pushes up gathers round its foot: it goes down into the sea in rags of mist and not at a line. Light and
 * cover of what lies right before the rock, by how high over the sea it is. Not in the first stretch.
 */
fn footMist(ray: vec3f, t: f32) -> vec4f {
  // Seen steeply from above the sea has no line at a rock anyway.
  let there = seaClimb(env.clock.z) * smoothstep(70.0, 190.0, t) * smoothstep(-0.42, -0.31, ray.y);
  if (there <= 0.0) { return vec4f(0.0); }
  let p = view.eye.xyz + ray * t; let m = topAt(p.xz);
  if (abs(p.y - m.y) > 50.0) { return vec4f(0.0); }
  // Over the sea as it is seen, heaps and hollows and all.
  let over = p.y - m.y - deepAt(vec3f(p.x, m.y, p.z), m, t * 0.0022).x;
  let drift = p + vec3f(0.75, 0.10, 0.45) * env.clock.x * env.cloud.w;
  let a = textureSampleLevel(tNoise, sWrap, drift / vec3f(170.0, 70.0, 170.0), max(log2(t * 0.0012), 0.0));
  let b = textureSampleLevel(tNoise, sWrap, drift.zyx / vec3f(58.0, 26.0, 58.0) + 0.4, max(log2(t * 0.0030), 0.0));
  // In the dark it lies a little deeper: with the sun gone the air over the sea cools.
  let dark = smoothstep(0.06, -0.08, env.day.y);
  let high = 9.0 + 2.0 * dark + 30.0 * (a.b - 0.5) + 16.0 * (b.b - 0.5) + 8.0 * (b.a - 0.5);
  let cover = mix(0.84, 0.62, dark) * there * exp(-pow(max(over, 0.0) / max(high, 3.0), 1.25)) * smoothstep(-16.0, -3.0, over);
  if (cover < 0.004) { return vec4f(0.0); }
  // Lit as the cloud around it, a little before the rock. Of the low sun it has only a part: the rock and the heaps beside it
  // stand in its light, and brighter than they are it would draw a pale ghost of the rock.
  let q = p - ray * 7.0;
  return vec4f(0.95 * cloudLight(q, m, max(-over, 0.0) + 4.0, glowAt(dot(ray, env.sunDir.xyz)), t * 0.0022, skyInCloud(ray), mix(0.38, 0.10, dark) * sunReach(tReach, sClamp, q).x), 1.0) * cover;
}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let depth = textureLoad(tDepth, vec2i(at.xy), 0);
  let uv = at.xy * view.size.zw;
  let ray = rayAt(at.xy);
  let slant = 1.0 / max(dot(ray, view.forward.xyz), 1e-3);
  let z = select(1e5, view.forward.w / max(depth, 1e-9), depth > 0.0);
  let t = z * slant;

  // The four nearest cloud pixels. Best is a ray that ended about where this pixel lies; one that went on behind it can
  // be cut short; one that was stopped by something nearer says little.
  let grid = vec2f(textureDimensions(tCloud));
  let q = at.xy / job.div - 0.5; let b = floor(q); let f = q - b;
  var cloud = vec4f(0.0); var mid = 0.0; var sum = 0.0; var good = 0.0;
  for (var i = 0u; i < 16u; i++) {
    // Needles and thin edges inside the cloud can slip between the four: then the ring around them is asked too.
    if (i == 4u && good > 0.06) { break; }
    var o = vec2f(f32(i & 1u), f32(i >> 1u));
    if (i >= 4u) { let k = RING[i - 4u]; o = vec2f(f32(k & 3u), f32(k >> 2u)) - 1.0; }
    let c = clamp(vec2i(b + o), vec2i(0), vec2i(grid) - 1);
    let a = textureLoad(tCloudAt, c, 0).xyz;
    var s = textureLoad(tCloud, c, 0);
    let short = a.y < min(t, 20000.0) * 0.96 - 1.0 && s.a > 0.02;
    let past = a.y > t * 1.06 + 2.0;
    if (past && s.a < 0.98) {
      // The ray went on behind this pixel. From where its cloud began and how thick it was, the part in front.
      let deep = max(a.x - a.z, 0.5);
      let sigma = select(-log(s.a) * 0.5, 1.0, s.a < 0.3) / deep;
      let left = max(exp(-sigma * max(t - a.z, 0.0)), s.a);
      s = vec4f(s.rgb * (1.0 - left) / (1.0 - s.a), left);
    }
    let ok = !short;
    let share = select(0.1 / (0.5 + dot(o - f, o - f)), mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) + 1e-3, i < 4u);
    let w = share * select(1e-3, select(1.0, 0.15, past), ok);
    good += select(0.0, share, ok);
    cloud += s * w; mid += min(a.x, t) * w; sum += w;
  }
  cloud /= sum; mid /= sum;
  // The last kilometres of the sea turn into the colour of the sky above them, so it ends in no line.
  if (env.curve.w > 0.0 && mid > 2500.0) { cloud = vec4f(mix(cloud.rgb, rimAir(ray) * (1.0 - cloud.a), env.curve.w * smoothstep(2500.0, 12500.0, mid)), cloud.a); }

  // A nudge within the cell, new each frame, hides the grid; the temporal pass smooths it out.
  let j = vec2f(ign(at.xy, u32(env.clock.y)), ign(at.yx + 41.0, u32(env.clock.y))) - 0.5;
  let cell = uv + j / vec2f(textureDimensions(tMist).xy) * 0.9;
  let full = mistAt(cell, min(z, 8900.0));
  var light = full.rgb;
  if (cloud.a < 0.999) {
    let front = mistAt(cell, min(mid / slant, z));
    light = front.rgb + front.a * cloud.rgb + cloud.a * (full.rgb - front.rgb);
  }
  let through = full.a * cloud.a;
  if (depth > 0.0) {
    let foot = footMist(ray, t);
    return vec4f(light + through * foot.rgb, through * (1.0 - foot.a));
  }

  var sky = skyBehind(ray, stars(ray));
  // Low over the cloud it looks great and red, as the eye has it and the moon at the summit does; high up it is small.
  let low = 1.0 - smoothstep(0.02, 0.24, env.day.y);
  let DISC = mix(0.0062, 0.0200, low);
  let off = acos(clamp(dot(ray, env.day.xyz), -1.0, 1.0)) / DISC;
  if (off < 1.1 && env.day.y > -0.02) {
    let limb = sqrt(max(1.0 - off * off, 0.0));
    let disc = SOLAR * env.clock.w * sunThrough(tAir, sClamp, R_GROUND + EYE_KM, env.day.y) * smoothstep(-0.0015, 0.0015, ray.y);
    let face = disc / (PI * 0.0062 * 0.0062);
    // Held to what the lens can still show as a colour.
    sky += face * min(1.0, mix(900.0, 14.0, low) / max(luma(face), 1e-4)) * (0.4 + 0.6 * limb) * (1.0 - smoothstep(0.96, 1.03, off));
  }
  let heap = heaps(ray);
  sky = sky * (1.0 - heap.a) + heap.rgb;
  sky = mix(sky, rimAir(ray), 0.9 * exp(-max(ray.y, 0.0) * 42.0));
  return vec4f(light + sky * through, 0.0);
}
`;
