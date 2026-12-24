import { CLOUDS } from "../../scene/layout";
import { CLOUD_HEAD, PLACE_HEAD } from "./clouds";

const f = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));
const vec = (...x: number[]) => `vec${x.length}f(${x.map(f).join(", ")})`;

/**
 * The box of air that holds the cloud where it falls over the ridge. Turned so that x runs along the ridge, y up
 * and z out over the gorge, with z = 0 at the lip.
 */
export const POUR_BOX = { at: [-12, -219], along: [0.9124, -0.4093], out: [0.4093, 0.9124], low: [-64, -42, -40], size: [128, 132, 128] } as const;

/** From the world into that box and back, and the thickness of the cloud read there. */
export const POUR = /* wgsl */ `
const P_AT = ${vec(...POUR_BOX.at)}; const P_ALONG = ${vec(...POUR_BOX.along)}; const P_OUT = ${vec(...POUR_BOX.out)};
const P_LOW = ${vec(...POUR_BOX.low)}; const P_SIZE = ${vec(...POUR_BOX.size)};
fn turnToPour(d: vec3f) -> vec3f { return vec3f(dot(d.xz, P_ALONG), d.y, dot(d.xz, P_OUT)); }
fn toPour(p: vec3f) -> vec3f { return turnToPour(p - vec3f(P_AT.x, 0.0, P_AT.y)); }
fn outOfPour(q: vec3f) -> vec3f { let o = P_AT + P_ALONG * q.x + P_OUT * q.z; return vec3f(o.x, q.y, o.y); }
/** 1 well inside the box, falling to 0 at its walls: there the cloud passes over into the sea outside. */
fn pourShare(q: vec3f) -> f32 {
  let a = q - P_LOW; let b = P_SIZE - a;
  return sat(min(min(min(a.x, b.x) / 14.0, min(a.z, b.z) / 14.0), a.y / 10.0));
}
/** Where a ray enters and leaves the box. */
fn pourSpan(q: vec3f, d: vec3f) -> vec2f {
  let inv = 1.0 / select(d, vec3f(1e-5), abs(d) < vec3f(1e-5));
  let a = (P_LOW - q) * inv; let b = (P_LOW + P_SIZE - q) * inv;
  let lo = min(a, b); let hi = max(a, b);
  return vec2f(max(max(lo.x, lo.y), max(lo.z, 0.0)), min(hi.x, min(hi.y, hi.z)));
}
/**
 * The path of the fall laid out flat: along the ridge, metres travelled, metres out from the path. It runs level to
 * the lip, bends over it and goes down steeply. Lengths stay lengths, so puffs carried along it are never pulled
 * into streaks.
 */
fn unrolled(q: vec3f) -> vec3f {
  const R = 17.0; const TURN = 1.24;
  let r = vec2f(q.z - 3.0, q.y - (60.0 - R));
  if (r.x <= 0.0) { return vec3f(q.x, r.x, r.y - R); }
  let a = atan2(r.x, r.y);
  if (a < TURN) { return vec3f(q.x, a * R, length(r) - R); }
  return vec3f(q.x, TURN * R + r.x * cos(TURN) - r.y * sin(TURN), r.x * sin(TURN) + r.y * cos(TURN) - R);
}
/** Extinction from what the volume holds: metres under the lumpy surface, and thickness at the core. Thin cloud has softer edges. */
fn pourSigma(v: vec2f) -> f32 { return v.y * smoothstep(0.0, mix(5.5, 2.4, sat(v.y * 6.0)), v.x); }
`;

/** Once: the rock as a thick slow flow feels it, seen from above. Its soft shape, and the height of the lip. */
export const POUR_BED = /* wgsl */ `
${PLACE_HEAD}
${POUR}
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
fn bed(q: vec2f, n: u32) -> f32 {
  var sum = vec2f(0.0);
  // Wider along the ridge than across it: the flow fills notches, and ribs of rock stand out of it.
  for (var i = 0u; i < n; i++) {
    let o = vogel(i, n, 0.1); let k = 1.0 - dot(o, o);
    sum += vec2f(clamp(rock(outOfPour(vec3f(q.x + o.x * 25.0, 0.0, q.y + o.y * 13.0)).xz), -60.0, 64.0), 1.0) * k;
  }
  // Where the wall steps back the cloud does not follow: it keeps falling in its own curve.
  let e = max(q.y - 3.0, 0.0);
  return max(sum.x / sum.y, 57.0 - 3.4 * (e - 8.0 * (1.0 - exp(-e / 8.0))) - 3.0 * max(abs(q.x - 1.0) - 30.0, 0.0));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let q = P_LOW.xz + (vec2f(id.xy) + 0.5) / vec2f(textureDimensions(dst)) * P_SIZE.xz;
  var lip = -60.0;
  for (var i = -5; i <= 5; i++) { lip = max(lip, bed(vec2f(q.x, f32(i) * 4.0), 48u)); }
  textureStore(dst, id.xy, vec4f(bed(q, 320u), lip, 0.0, 0.0));
}
`;

/** The bed is looked for this far, metres. The cloud lying on it is never thicker than DEEPEST. */
const FAR = 56;
const DEEPEST = 34;

/** Once: how far every point of the box is from that soft bed, below it negative; and the height of the lip there. */
export const POUR_SHAPE = /* wgsl */ `
const FAR = ${f(FAR)}; const LOW = ${vec(...POUR_BOX.low)}; const SIZE = ${vec(...POUR_BOX.size)};
@group(0) @binding(0) var tBed: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
@group(0) @binding(2) var dst: texture_storage_3d<rgba16float, write>;
fn apart(at: vec2f, o: vec2f, y: f32, inside: bool) -> f32 {
  let bed = textureSampleLevel(tBed, s, at + o / SIZE.xz, 0.0).x;
  return dot(o, o) + sq(select(max(y - bed, 0.0), max(bed - y, 0.0), inside));
}
fn sq(x: f32) -> f32 { return x * x; }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let at = (vec3f(id) + 0.5) / vec3f(textureDimensions(dst)); let q = LOW + at * SIZE;
  let here = textureSampleLevel(tBed, s, at.xz, 0.0);
  let under = here.x - q.y;
  // The nearest solid column from outside, the nearest open one from inside: first roughly, then closely around it.
  var near = 1e4; var best = vec2f(0.0);
  for (var j = -9; j <= 9; j++) { for (var i = -9; i <= 9; i++) {
    let o = vec2f(f32(i), f32(j)) * 6.2; let d = apart(at.xz, o, q.y, under > 0.0);
    if (d < near) { near = d; best = o; }
  } }
  for (var step = 1.3; step > 0.2; step *= 0.22) {
    let around = best;
    for (var j = -5; j <= 5; j++) { for (var i = -5; i <= 5; i++) {
      let o = around + vec2f(f32(i), f32(j)) * step; let d = apart(at.xz, o, q.y, under > 0.0);
      if (d < near) { near = d; best = o; }
    } }
  }
  textureStore(dst, id, vec4f(select(1.0, -1.0, under > 0.0) * min(sqrt(near), FAR), here.y, 0.0, 0.0));
}
`;

/**
 * What is left of the falling cloud. On the way to the forge the sea climbs over it; still drawn after that, its bright flank
 * stood under every rock that ends a ray there, with an edge like torn paper. Needs env.
 */
export const POUR_LEFT = /* wgsl */ `
fn pourLeft() -> f32 { return 1.0 - smoothstep(239.0, 255.0, env.clock.z); }
`;

const SEEN = /* wgsl */ `
${POUR_LEFT}
/** Far off, behind the eye or under the sea nothing needs to be renewed. */
fn unseen() -> bool {
  let c = vec3f(P_AT.x, 20.0, P_AT.y) - view.eye.xyz;
  return dot(c, view.forward.xyz) < -112.0 || length(c) > 1400.0 || pourLeft() <= 0.0;
}
`;

/**
 * The cloud inside the box, new each frame. It rolls over the lip as one thick bank, tears into falls of
 * different width, and each wears away on its way down.
 */
export const POUR_FILL = /* wgsl */ `
${CLOUD_HEAD}
${POUR}
${SEEN}
@group(0) @binding(2) var tShape: texture_3d<f32>;
@group(0) @binding(3) var dst: texture_storage_3d<rgba16float, write>;
/** The bed read along smooth curves: its cells are twice as wide as the cloud's. */
fn shapeAt(uvw: vec3f) -> vec4f {
  let size = vec3f(textureDimensions(tShape)); let q = uvw * size - 0.5; let i = floor(q); let f = q - i;
  let w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0; let w1 = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f); let w3 = f * f * f / 6.0;
  let g0 = w0 + w1; let g1 = 1.0 - g0;
  let a = (i - 0.5 + w1 / g0) / size; let b = (i + 1.5 + w3 / g1) / size;
  var sum = vec4f(0.0);
  for (var k = 0u; k < 8u; k++) {
    let far = vec3<bool>((k & 1u) != 0u, (k & 2u) != 0u, (k & 4u) != 0u);
    let w = select(g0, g1, far);
    sum += textureSampleLevel(tShape, sClamp, select(a, b, far), 0.0) * w.x * w.y * w.z;
  }
  return sum;
}
fn cell(i: vec3i) -> f32 {
  var v = vec3u(i + 4096) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> vec3u(16u); v.x += v.y * v.z;
  return f32(v.x >> 8u) / 16777216.0 - 0.5;
}
/** Broad smooth waves, -0.5 to 0.5, worked out here: the noise texture's 256 steps would show as terraces where they are blown up this much. */
fn broad(p: vec3f) -> f32 {
  let i = vec3i(floor(p)); let f = p - floor(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = mix(mix(cell(i), cell(i + vec3i(1, 0, 0)), u.x), mix(cell(i + vec3i(0, 1, 0)), cell(i + vec3i(1, 1, 0)), u.x), u.y);
  let b = mix(mix(cell(i + vec3i(0, 0, 1)), cell(i + vec3i(1, 0, 1)), u.x), mix(cell(i + vec3i(0, 1, 1)), cell(i + vec3i(1, 1, 1)), u.x), u.y);
  return mix(a, b, u.z);
}
/** One fall: where along the ridge, half width, metres it falls before it is gone. */
fn tongue(x: f32, down: f32, at: f32, wide: f32, reach: f32) -> f32 {
  return exp(-sq((x - at) / (wide + down * 0.05))) * (1.0 - smoothstep(reach * 0.55, reach, down));
}
/** The one on the right runs down beside a rib of the peak. Torn up it would leave scraps on the rock, so it holds together. */
fn falls(along: f32, x: f32, down: f32, breath: f32) -> f32 {
  let calm = mix(along, x, 0.3);
  return min(tongue(x, down, -5.0, 11.5, 94.0 * breath) + 0.9 * tongue(x, down, -28.0, 4.5, 54.0) + tongue(calm, down, 12.0, 8.5, 80.0 * breath), 1.15);
}
/** One bank at the lip, separate falls further down. */
fn flowAt(along: f32, x: f32, down: f32, breath: f32) -> f32 {
  let crest = smoothstep(-46.0, -29.0, along) * smoothstep(32.0, 20.0, along);
  let rib = mix(1.0, smoothstep(22.0, 16.0, along), smoothstep(-4.0, 6.0, down));
  return crest * rib * mix(1.0, falls(along, x, down, breath), smoothstep(-6.0, 20.0, down));
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(dst);
  if (any(id >= size) || unseen()) { return; }
  let uvw = (vec3f(id) + 0.5) / vec3f(size);
  let q = P_LOW + uvw * P_SIZE; let p = outOfPour(q);
  // The lake behind the ridge and the sea below, as they are outside. Between them is a cliff too steep for the map
  // of heights, so each is read well away from it and the lake is cut off clean at the lip.
  let lakeTop = topAt(outOfPour(vec3f(q.xy, min(q.z, -13.0))).xz);
  let lowTop = topAt(outOfPour(vec3f(q.xy, max(q.z, 13.0))).xz);
  var lake = deepAt(p, lakeTop, 1.4);
  lake.x = min(lake.x, -2.0 - q.z);
  let low = deepAt(p, lowTop, 1.4);
  let sea = max(lake.x, low.x);
  let seaSigma = env.cloud.y * select(lowTop.sigma * low.y, lakeTop.sigma * lake.y, lake.x > low.x);
  let s = shapeAt(uvw);
  // Rays trust this as a distance, so clear air near the fall must not hold the way down to the sea.
  var out = vec2f(max(sea, min(-7.0, max(${f(DEEPEST)} - s.r, -26.0 - q.z))), seaSigma);
  if (s.r < ${f(DEEPEST)} && q.z > -26.0) {
    let t = env.clock.x * env.cloud.w;
    let w = unrolled(q);
    let down = max(s.g - q.y, 0.0);
    // The falls wander sideways a little on their way and swell and shrink over a minute.
    let sway = 5.0 * sin(w.y * 0.047 + q.x * 0.06 - t * 0.021) + 3.0 * sin(w.y * 0.11 - q.x * 0.09 + 1.7);
    let a = textureSampleLevel(tNoise, sWrap, vec3f(w.x + sway, (w.y - t * 3.6) / 1.5, w.z - t * 0.35) / 53.0, 1.2);
    let b = textureSampleLevel(tNoise, sWrap, vec3f(w.x - sway, (w.y - t * 4.6) / 1.35, w.z - t * 0.6) / 26.0 + 0.4, 2.2);
    let worn = smoothstep(14.0, 78.0, down);
    // Broad waves tear the edges of the falls. No fine ones: the falls' steep flanks would blow them up.
    let tear = broad(vec3f(w.x / 19.0, (w.y - t * 3.2) / 27.0, t * 0.02)) + 0.4 * broad(vec3f(w.x / 9.0 + 7.3, (w.y - t * 3.6) / 13.0, t * 0.03));
    let x = q.x + sway * smoothstep(-5.0, 30.0, down) + tear * 22.0;
    let breath = 1.0 + 0.16 * sin(t * 0.09 + q.x * 0.05);
    // Scraps too thin to be a fall of their own go, or they hang about beside it like smoke.
    let whole = flowAt(q.x, x, down, breath);
    let flow = whole * smoothstep(0.10, 0.30, whole);
    // How steep the flanks of the falls are, and the two ends of the whole.
    let flank = 0.5 * (flowAt(q.x + 1.0, x + 1.0, down, breath) - flowAt(q.x - 1.0, x - 1.0, down, breath));
    let lobe = broad(vec3f(w.x, w.y - t * 3.0, w.z) / 33.0 + 0.6);
    // Low down they are drawn out into trailing veils.
    let veil = textureSampleLevel(tNoise, sWrap, vec3f(w.x / 31.0, (w.y - t * 4.4) / 56.0, w.z / 36.0 - t * 0.012), 1.6);
    let calm = mix(0.6, 1.0, smoothstep(-6.0, 26.0, w.y));
    let lumps = mix(((a.r - 0.5) * 16.0 + (b.r - 0.5) * 11.0) * calm, (a.b - 0.5) * 20.0 + (veil.b - 0.5) * 17.0 + (veil.a - 0.5) * 6.0, worn * 0.85)
      // Where no fall runs a lump must not make a cloud of its own: it would sit on the rock like a scrap of wool.
      * mix(0.25, 1.0, smoothstep(0.0, 0.3, flow));
    let head = clamp(${f(CLOUDS.behindRidge + 1)} - s.g, 6.0, 20.0);
    let thick = head * mix(1.0, 0.7, smoothstep(0.0, 50.0, down)) + lobe * 22.0 * smoothstep(-14.0, 26.0, w.y);
    // It reaches a little into the soft bed, to the real rock. Where no fall runs that closes too, or a thin sheet would be left inside.
    let within = mix(-18.0, 9.0, smoothstep(0.0, 0.5, flow));
    // Closer to a true distance on those flanks, for the rays and for the light, which both read it as one.
    let slope = 1.5 * (thick + 9.0) * flank;
    var deep = min((mix(-9.0, thick, flow) - s.r) / sqrt(1.0 + slope * slope), s.r + within) + lumps - worn * 3.0;
    // Behind the lip it comes out of the lake.
    deep -= 26.0 * smoothstep(-6.0, -24.0, q.z);
    let own = smoothstep(-3.0, 3.0, deep - sea);
    let sigma = mix(0.24, 0.03, sqrt(worn)) * env.cloud.y;
    out = vec2f(max(deep, sea) + 1.5 * (1.0 - abs(own * 2.0 - 1.0)), mix(seaSigma, sigma, own));
  }
  textureStore(dst, id, vec4f(clamp(out.x, -60.0, 60.0), out.y, 0.0, 0.0));
}
`;

/** What shades each point of the box from what lights it: sunlight through the cloud, and the sky from behind and from the sun's side. */
export const POUR_LIGHT = /* wgsl */ `
${CLOUD_HEAD}
${POUR}
${SEEN}
@group(0) @binding(2) var tPour: texture_3d<f32>;
@group(0) @binding(3) var dst: texture_storage_3d<rgba16float, write>;
fn stuff(uvw: vec3f) -> f32 {
  if (any(uvw < vec3f(0.0)) || any(uvw > vec3f(1.0))) { return 0.0; }
  // Softer than the eye sees it, or each step of the way would print its own edge.
  let v = textureSampleLevel(tPour, sClamp, uvw, 0.0).xy;
  return v.y * smoothstep(-1.5, 5.5, v.x);
}
fn seen(uvw: vec3f, d: vec3f) -> f32 {
  let e = d / P_SIZE;
  return exp(-(stuff(uvw + e * 3.0) * 5.0 + stuff(uvw + e * 9.0) * 8.0 + stuff(uvw + e * 20.0) * 14.0) * 0.8);
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(dst);
  if (any(id >= size) || unseen()) { return; }
  let uvw = (vec3f(id) + 0.5) / vec3f(size);
  // Only well away from the cloud, so that its skin never mixes with a cell that was skipped.
  if (textureLoad(tPour, id, 0).x < -20.0) { textureStore(dst, id, vec4f(0.0)); return; }
  let l = turnToPour(env.sunDir.xyz);
  var tau = 0.0; var last = 0.0; var r = 1.6;
  for (var i = 0; i < 8; i++) { tau += stuff(uvw + l * (last + r) * 0.5 / P_SIZE) * (r - last); last = r; r *= 1.65; }
  let bright = normalize(vec3f(normalize(turnToPour(vec3f(env.day.x, 0.0, env.day.z))).xz, 0.75).xzy);
  let up = seen(uvw, vec3f(0.0, 1.0, 0.0));
  let ahead = seen(uvw, bright);
  // The gorge in front is open, so the face also gets light from the side of the air it looks at.
  let back = 0.28 * up + 0.30 * seen(uvw, vec3f(0.0, 0.62, 0.78)) + 0.14 * seen(uvw, vec3f(0.0, 0.0, 1.0)) + 0.14 * seen(uvw, vec3f(0.8, 0.3, 0.52)) + 0.14 * seen(uvw, vec3f(-0.8, 0.3, 0.52));
  // Kept as depth of shade, whose exponential is the light: it changes evenly from cell to cell, light does not.
  textureStore(dst, id, vec4f(tau * 0.25, -log(max(vec2f(back, 0.4 * up + 0.6 * ahead), vec2f(1e-4))), 0.0));
}
`;
