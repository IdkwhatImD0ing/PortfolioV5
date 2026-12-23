/** WGSL shared by every pass: small maths, packing, sampling patterns. No bindings. */
export const COMMON = /* wgsl */ `
const PI = 3.14159265359;
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.0), vec3f(1.0)); }
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn sq(x: f32) -> f32 { return x * x; }

fn octEncode(n: vec3f) -> vec2f {
  let p = n.xy / (abs(n.x) + abs(n.y) + abs(n.z));
  let q = select(p, (1.0 - abs(p.yx)) * select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0)), n.z <= 0.0);
  return q * 0.5 + 0.5;
}
fn octDecode(e: vec2f) -> vec3f {
  let f = e * 2.0 - 1.0;
  var n = vec3f(f, 1.0 - abs(f.x) - abs(f.y));
  let t = sat(-n.z);
  n = vec3f(n.xy + select(vec2f(t), vec2f(-t), n.xy >= vec2f(0.0)), n.z);
  return normalize(n);
}
/** Shared-exponent colour, 9 bits a channel and 5 bits of exponent (the layout of rgb9e5ufloat). */
fn unpackRgb9e5(v: u32) -> vec3f {
  let e = exp2(f32(v >> 27u) - 24.0);
  return vec3f(f32(v & 511u), f32((v >> 9u) & 511u), f32((v >> 18u) & 511u)) * e;
}
fn hash12(p: vec2f) -> f32 {
  var p3 = fract(vec3f(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
fn hash33(p: vec3f) -> vec3f {
  var p3 = fract(p * vec3f(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}
/** Interleaved gradient noise: an even spread over any 3 x 3 pixels, moved every frame for the temporal pass. */
fn ign(p: vec2f, frame: u32) -> f32 {
  let q = p + 5.588238 * f32(frame % 64u);
  return fract(52.9829189 * fract(dot(q, vec2f(0.06711056, 0.00583715))));
}
fn vogel(i: u32, n: u32, turn: f32) -> vec2f {
  let r = sqrt((f32(i) + 0.5) / f32(n));
  let a = f32(i) * 2.39996323 + turn * 2.0 * PI;
  return r * vec2f(cos(a), sin(a));
}
/**
 * The sun's shadow map read for smoke, petals, mist and cloud: one reading, as all of them blur it anyway. While something
 * fades (geo/layout.ts FADED) its shadow is a sieve of dots, which one reading would show: then the mean of a small ring.
 * counts: the one in Env, for the width of a map and whether anything fades.
 */
fn sunTap(map: texture_depth_2d_array, by: sampler_comparison, uv: vec2f, layer: u32, deep: f32, counts: vec4f) -> f32 {
  if (counts.w <= 0.0) { return textureSampleCompareLevel(map, by, uv, layer, deep); }
  var lit = 0.0;
  for (var i = 0u; i < 8u; i++) { lit += textureSampleCompareLevel(map, by, uv + vogel(i, 8u, 0.0) * 3.5 / counts.y, layer, deep); }
  return lit / 8.0;
}
fn basis(n: vec3f) -> mat3x3f {
  let s = select(-1.0, 1.0, n.z >= 0.0);
  let a = -1.0 / (s + n.z);
  let b = n.x * n.y * a;
  return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n);
}
fn valueNoise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let h = vec4f(0.0, 1.0, 57.0, 113.0);
  let n = dot(i, vec3f(1.0, 57.0, 113.0));
  let s = fract(sin((vec4f(n) + vec4f(h.x, h.y, h.z, h.z + 1.0)) * 0.0174533) * 43758.5453);
  let t = fract(sin((vec4f(n + 113.0) + vec4f(h.x, h.y, h.z, h.z + 1.0)) * 0.0174533) * 43758.5453);
  let a = mix(mix(s.x, s.y, u.x), mix(s.z, s.w, u.x), u.y);
  let b = mix(mix(t.x, t.y, u.x), mix(t.z, t.w, u.x), u.y);
  return mix(a, b, u.z);
}
`;
