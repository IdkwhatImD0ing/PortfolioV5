import { COMMON } from "../common";

/**
 * Heaped clouds of a fair day, kilometres off: they stand along the horizon, towers with heads like cauliflower and feet
 * that go down into haze. They hang so far away that the visitor's own way does not shift them, so they are not worked out
 * for every pixel of every picture but drawn into a ring once round the horizon, by direction, a slice of it at a time
 * (passes/air/heaps.ts), and the picture reads that. A ray can then take as many steps as it needs, nothing of it hangs on
 * dice, and it looks the same at every level.
 *
 * What the ring holds is not light but what the clouds do with it, so it follows the hour at once and only the shape of
 * their shade comes a moment late: r = the part of the sun's or the moon's light they send here, g = that of the sky's,
 * b = how much of the clear sky's own light the air before them adds, a = how much of the sky they hide.
 */
export const RING = {
  /** The highest it reaches, as the y of a direction. */
  top: 0.3,
  /** Rows left free above and below, so that a wide read does not come round from the other end. */
  rim: 3,
} as const;

/** Kilometres a second they drift, and about how far off they are, km: to move the ring along between two makes of it. */
const DRIFT = /* wgsl */ `
const HEAP_DRIFT = vec2f(0.016, 0.006);
const HEAP_FAR = 24.0;
`;

export const HEAP_DRAW = /* wgsl */ `
${COMMON}
${DRIFT}
struct Shot {
  /** towards the sun or the moon, whichever lights them; how much of the sky they take */
  sun: vec4f,
  /** seconds, first column of this slice (they go on round the horizon), how far they part before the sun (0 = not) */
  at: vec4f,
}
@group(0) @binding(0) var<uniform> shot: Shot;
@group(0) @binding(1) var tNoise: texture_3d<f32>;
@group(0) @binding(2) var sWrap: sampler;
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
const TWICE_EARTH = 12723.5;
/** Their feet and the highest head, km over the eye. */
const LOW = 0.10; const HIGH = 4.3;
/** None nearer than this and none beyond, km: they leave the sky above them clear. */
const NEAR = 13.0; const FAR = 62.0;
fn noise(p: vec3f, lod: f32) -> vec4f { return textureSampleLevel(tNoise, sWrap, p, lod); }
/** What is the same for all looks around one place: how much of the cloud is left there, how coarse the ring is. */
struct Ray { lot: f32, lod: f32 }
/** Whether the last place asked for finely lies on a knob (above 0) or in a fold between two. */
var<private> knob: f32;
/**
 * How much cloud stands over a place, 0 to 1 (below 0: none, and the less the farther off the next one is), and how high it
 * towers: here a bank of low heaps, there one that has shot up.
 */
fn lotAt(p: vec2f) -> vec2f {
  let wide = noise(vec3f(p * 0.0145, 0.43), 0.0).b;
  let near = noise(vec3f(p * 0.052 + 0.37, 0.81), 0.0).r;
  let from0 = 0.63 - 0.30 * shot.sun.w; let k = (wide * 0.55 + near * 0.45 - from0) / (0.27 + 0.02 * shot.sun.w);
  return vec2f(select(smoothstep(0.0, 1.0, k), k, k < 0.0), mix(0.58, 1.18, smoothstep(0.34, 0.76, near)));
}
/**
 * How deep inside a cloud a place is, about in shares of a kilometre (below 0: outside, and at least so far away). A heap is
 * a body that narrows upwards, and round knobs on round knobs push its skin out. \`fine\`: with the small knobs too.
 * \`plan\`: what lotAt says, asked \`again\` or taken from a place close by.
 */
fn deepIn(q: vec3f, h: f32, fine: bool, ray: Ray, plan: ptr<function, vec2f>, again: bool) -> f32 {
  // All reads at once: the card waits for them side by side, and a slice is so narrow that it is the waiting that costs.
  let v = noise(q * vec3f(0.088, 0.105, 0.088), 0.0) - 0.5;
  let b = noise(q * vec3f(0.23, 0.26, 0.23) + 0.31, ray.lod - 1.4).r - 0.5;
  let small = noise(q * vec3f(0.62, 0.70, 0.62) + 0.17, ray.lod).r - 0.5;
  // Over its plan a tower leans and swells, or every cloud would be as wide above as below.
  if (again) { *plan = lotAt(q.xz + v.b * vec2f(2.0, 1.5) * sat(h * 3.0)); }
  let lot = *plan;
  // The few clouds of the night stay lower than the many of a warm day: over the summit the moon hangs clear of them.
  let need = mix(3.0, 2.05, smoothstep(0.25, 0.50, shot.sun.w)) * pow(sat(h / lot.y), 1.5);
  let body = mix(-0.40, 1.15, lot.x * ray.lot) - need - smoothstep(0.8, 1.0, h);
  if (body < -0.80) { return body + 0.40; }
  // Knobs show on the heads, the feet are drawn out flat. Far from any body there are none, or single balls would hang there.
  var d = body + (v.r * 0.85 + b * 0.72) * mix(0.45, 1.0, smoothstep(0.0, 0.22, h)) * mix(0.4, 1.0, smoothstep(-0.55, -0.05, body));
  if (fine) { d += small * 0.36; knob = b + small; }
  return d - 0.20 * smoothstep(0.07, 0.0, h);
}
/** Extinction per km. */
fn thickAt(deep: f32, h: f32) -> f32 { return smoothstep(0.0, mix(0.34, 0.13, smoothstep(0.0, 0.25, h)), deep) * mix(3.0, 11.0, smoothstep(0.0, 0.16, h)); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(dst));
  let px = vec2u((id.x + u32(shot.at.y)) % u32(size.x), id.y);
  let turn = (f32(px.x) + 0.5) / size.x * 2.0 * PI;
  let up = (f32(px.y) + 0.5 - ${RING.rim}.0) / (size.y - ${2 * RING.rim}.0) * ${RING.top};
  if (up <= 0.0 || up >= ${RING.top}) { textureStore(dst, px, vec4f(0.0)); return; }
  let flat = sqrt(1.0 - up * up);
  let d = vec3f(cos(turn) * flat, up, sin(turn) * flat);
  let drift = vec3f(HEAP_DRIFT.x, 0.0, HEAP_DRIFT.y) * shot.at.x;
  let sun = shot.sun.xyz;
  let c = dot(d, sun);
  // Light that met one drop goes on nearly straight, light that met many has lost its way.
  let once = 0.060 + 0.10 * pow(sat(c * 0.5 + 0.5), 4.0) + 0.62 * pow(sat(c), 26.0);
  let often = 0.062 + 0.045 * pow(sat(c * 0.5 + 0.5), 3.0);
  // They part before the low sun, so that one sees it rise and set.
  let whole = 1.0 - shot.at.z * smoothstep(0.955, 0.998, c);
  var t = NEAR; var left = 1.0; var out = vec3f(0.0); var went = 0.0;
  for (var i = 0; i < 240; i++) {
    let alt = up * t + t * t / TWICE_EARTH;
    let h = (alt - LOW) / (HIGH - LOW);
    if (h >= 1.0 || t >= FAR || left < 0.03) { break; }
    if (h <= 0.0) { t += max((LOW - alt) / max(up + 0.004, 0.004) * 0.5, 0.15); continue; }
    let q = vec3f(d.x * t, alt, d.z * t) + drift;
    // The heaps end by themselves at both ends of the ray, they are not cut off there.
    let ray = Ray(smoothstep(NEAR, NEAR + 5.0, t) * smoothstep(FAR, FAR - 14.0, t) * whole, max(log2(t * 2.0 * PI / size.x * 0.62 * f32(textureDimensions(tNoise).x)), 0.0));
    var plan = vec2f(0.0);
    let deep = deepIn(q, h, true, ray, &plan, true);
    let fold = 1.0 - smoothstep(-0.42, 0.18, knob);
    let small = mix(0.0022, 0.0060, smoothstep(0.02, 0.25, deep)) * t;
    if (deep <= 0.0) { went = clamp(-deep * 0.8, 0.0040 * t, 1.6); t += went; continue; }
    // Jumped in too deep: back towards its skin, or the lengths of the jumps stand on it as contour lines.
    if (deep > 0.03 && went > small) { went *= 0.5; t -= went; continue; }
    went = 0.0;
    let thick = thickAt(deep, h);
    // What stands between here and the light: near it closely, farther on in wider steps.
    var shade = 0.0; var before = 0.0;
    for (var k = 0; k < 5; k++) {
      let far = 0.10 * pow(2.15, f32(k)); let s = mix(before, far, 0.6);
      let p = q + sun * s; let hs = h + sun.y * s / (HIGH - LOW);
      if (hs > 0.0 && hs < 1.0) { shade += thickAt(deepIn(p, hs, (k < 3), ray, &plan, (k > 2)), hs) * (far - before); }
      before = far;
    }
    let lit = exp(-shade * 1.3) * once + (exp(-shade * 0.30) * often + exp(-shade * 0.07) * 0.030) * (1.0 - 0.35 * fold);
    // The folds between the knobs see less of the sky than their heads, the feet less than the towers.
    let open = mix(0.36, 1.0, exp(-deep * 5.0)) * mix(0.55, 1.0, smoothstep(0.0, 0.45, h)) * (1.0 - 0.45 * fold);
    let part = left * (1.0 - exp(-thick * small));
    // The air before them takes them back into the sky: the farther, and the nearer to its floor, the more.
    let haze = 1.0 - exp(-t * (0.0075 + 0.030 * exp(-alt / 0.42)));
    out += part * vec3f(lit * (1.0 - haze), open * (1.0 - haze), haze);
    left -= part;
    t += small;
  }
  if (left < 0.03) { left = 0.0; }
  textureStore(dst, px, vec4f(out, 1.0 - left));
}
`;

/**
 * The ring as the picture reads it. Needs SKY, tHeapsOld and tHeapsNew (two makes of the ring, the one passes into the other),
 * sWrap and job (march.ts). Light they send, and how much of the sky they hide.
 */
export const HEAPS = /* wgsl */ `
${DRIFT}
/** A smooth read in four taps: the ring has fewer cells than the picture has pixels. */
fn heapRing(tex: texture_2d<f32>, d: vec3f, age: f32) -> vec4f {
  // Where what stands there now stood when this was drawn.
  let o = d.xz + HEAP_DRIFT * (age / HEAP_FAR);
  let size = vec2f(textureDimensions(tex));
  let p = vec2f(atan2(o.y, o.x) / (2.0 * PI) * size.x, clamp(d.y / ${RING.top}, 0.0, 1.0) * (size.y - ${2 * RING.rim}.0) + ${RING.rim}.0) - 0.5;
  let c = floor(p); let f = p - c;
  let w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0; let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  let w3 = f * f * f / 6.0; let w2 = 1.0 - w0 - w1 - w3;
  let g0 = w0 + w1; let g1 = w2 + w3;
  let a = (c - 0.5 + w1 / g0) / size; let b = (c + 1.5 + w3 / g1) / size;
  return (textureSampleLevel(tex, sWrap, a, 0.0) * g0.x + textureSampleLevel(tex, sWrap, vec2f(b.x, a.y), 0.0) * g1.x) * g0.y
       + (textureSampleLevel(tex, sWrap, vec2f(a.x, b.y), 0.0) * g0.x + textureSampleLevel(tex, sWrap, b, 0.0) * g1.x) * g1.y;
}
fn heaps(d: vec3f) -> vec4f {
  if (env.moonAir.w <= 0.0 || d.y <= 0.0 || d.y >= ${RING.top}) { return vec4f(0.0); }
  // Their feet go down into the haze over the sea.
  let ring = mix(heapRing(tHeapsOld, d, job.heapsAge.x), heapRing(tHeapsNew, d, job.heapsAge.y), job.heapsNew) * smoothstep(0.002, 0.06, d.y)
  // In a rush the gap comes a moment after the sun: until then it shines through.
    * (1.0 - 0.85 * smoothstep(0.9975, 0.9996, dot(d, env.day.xyz)) * smoothstep(-0.04, -0.02, env.day.y));
  if (ring.a <= 0.0) { return vec4f(0.0); }
  // The last light leaves their feet first and their heads last.
  let up = R_GROUND + EYE_KM + 0.3 + 24.0 * d.y;
  let sun = SOLAR * env.clock.w * (env.air.rgb * sunThrough(tAir, sClamp, up, env.day.y) + env.moonAir.rgb * 3.0 * env.day.w * sunThrough(tAir, sClamp, up, env.moon.y));
  let above = clearSky(vec3f(d.x * 0.3, 0.75, d.z * 0.3)) * 0.85;
  let below = (env.sunLight.rgb * max(env.sunDir.y, 0.0) * 0.6 + env.skyLight.rgb * 0.7) / PI * 0.55;
  return vec4f(sun * ring.r + mix(below, above, sat(d.y * 6.0)) * ring.g + clearSky(vec3f(d.x, max(d.y, 0.03), d.z)) * ring.b, ring.a);
}
`;
