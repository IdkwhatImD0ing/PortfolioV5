/**
 * Texture compression on the visitor's own graphics card. Pictures travel as small AVIF or WebP files and
 * become BC7 (colour) or BC5 (normals) here, so they are small on the wire and a quarter of the size in
 * graphics memory. Phones and tablets read ASTC instead. One compute pass per mip.
 */
export const MIP = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba8unorm, write>;
override NORMAL: bool = false;
override SRGB: bool = false;
fn lin(c: vec4f) -> vec4f { return select(c, vec4f(pow(c.rgb, vec3f(2.2)), c.a), SRGB); }
fn unlin(c: vec4f) -> vec4f { return select(c, vec4f(pow(c.rgb, vec3f(1.0 / 2.2)), c.a), SRGB); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(dst))) { return; }
  let p = id.xy * 2u; let top = textureDimensions(src) - 1u;
  var c = (lin(textureLoad(src, min(p, top), 0)) + lin(textureLoad(src, min(p + vec2u(1u, 0u), top), 0))
         + lin(textureLoad(src, min(p + vec2u(0u, 1u), top), 0)) + lin(textureLoad(src, min(p + vec2u(1u, 1u), top), 0))) * 0.25;
  textureStore(dst, id.xy, unlin(c));
}
`;

export const BC7 = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> dst: array<u32>;
struct Job { blocksX: u32, blocksY: u32, rowWords: u32, base: u32 }
@group(0) @binding(2) var<uniform> job: Job;
var<private> bits: array<u32, 4>;
var<private> at: u32;
fn put(v: u32, n: u32) {
  let w = at >> 5u; let s = at & 31u;
  bits[w] |= v << s;
  if (s + n > 32u) { bits[w + 1u] |= v >> (32u - s); }
  at += n;
}
// Mode 6: one pair of 8-bit rgba ends and sixteen steps between them.
const W = array<f32, 16>(0.0, 4.0, 9.0, 13.0, 17.0, 21.0, 26.0, 30.0, 34.0, 38.0, 43.0, 47.0, 51.0, 55.0, 60.0, 64.0);
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.blocksX || id.y >= job.blocksY) { return; }
  let top = textureDimensions(src) - 1u;
  var px: array<vec4f, 16>;
  var mean = vec4f(0.0);
  for (var i = 0u; i < 16u; i++) {
    px[i] = textureLoad(src, min(id.xy * 4u + vec2u(i & 3u, i >> 2u), top), 0) * 255.0;
    mean += px[i];
  }
  mean /= 16.0;
  // The block's main direction, by a few rounds of power iteration.
  var axis = vec4f(0.0);
  var far = -1.0;
  for (var i = 0u; i < 16u; i++) { let d = px[i] - mean; if (dot(d, d) > far) { far = dot(d, d); axis = d; } }
  for (var k = 0u; k < 4u; k++) {
    var next = vec4f(0.0);
    for (var i = 0u; i < 16u; i++) { let d = px[i] - mean; next += d * dot(d, axis); }
    let l = length(next);
    if (l < 1e-4) { break; }
    axis = next / l;
  }
  let al = length(axis);
  axis = select(vec4f(0.5), axis / max(al, 1e-6), al > 1e-6);
  var lo = 1e9; var hi = -1e9;
  for (var i = 0u; i < 16u; i++) { let t = dot(px[i] - mean, axis); lo = min(lo, t); hi = max(hi, t); }
  var a = clamp(mean + axis * lo, vec4f(0.0), vec4f(255.0));
  var b = clamp(mean + axis * hi, vec4f(0.0), vec4f(255.0));
  // One least-squares refit of the ends to the steps they led to.
  for (var pass_ = 0u; pass_ < 2u; pass_++) {
    let d = b - a; let dd = max(dot(d, d), 1e-4);
    var aa = 0.0; var ab = 0.0; var bb = 0.0; var ax = vec4f(0.0); var bx = vec4f(0.0);
    for (var i = 0u; i < 16u; i++) {
      let t = round(clamp(dot(px[i] - a, d) / dd, 0.0, 1.0) * 15.0) / 15.0;
      let s = 1.0 - t;
      aa += s * s; ab += s * t; bb += t * t; ax += px[i] * s; bx += px[i] * t;
    }
    let det = aa * bb - ab * ab;
    if (abs(det) < 1e-3) { break; }
    a = clamp((ax * bb - bx * ab) / det, vec4f(0.0), vec4f(255.0));
    b = clamp((bx * aa - ax * ab) / det, vec4f(0.0), vec4f(255.0));
  }
  // Seven bits a channel and one low bit shared by all four: try both low bits for each end.
  var ea = vec4u(0u); var eb = vec4u(0u); var pa = 0u; var pb = 0u;
  var best = 1e9;
  for (var p = 0u; p < 2u; p++) {
    let q = clamp(round((a - f32(p)) * 0.5), vec4f(0.0), vec4f(127.0));
    let r = a - (q * 2.0 + f32(p));
    if (dot(r, r) < best) { best = dot(r, r); ea = vec4u(q); pa = p; }
  }
  best = 1e9;
  for (var p = 0u; p < 2u; p++) {
    let q = clamp(round((b - f32(p)) * 0.5), vec4f(0.0), vec4f(127.0));
    let r = b - (q * 2.0 + f32(p));
    if (dot(r, r) < best) { best = dot(r, r); eb = vec4u(q); pb = p; }
  }
  var fa = vec4f(ea * 2u + pa); var fb = vec4f(eb * 2u + pb);
  var idx: array<u32, 16>;
  let d = fb - fa; let dd = max(dot(d, d), 1e-4);
  for (var i = 0u; i < 16u; i++) {
    let t = clamp(dot(px[i] - fa, d) / dd, 0.0, 1.0) * 64.0;
    var k = u32(clamp(round(t * 15.0 / 64.0), 0.0, 15.0));
    if (k > 0u && abs(W[k - 1u] - t) < abs(W[k] - t)) { k--; }
    if (k < 15u && abs(W[k + 1u] - t) < abs(W[k] - t)) { k++; }
    idx[i] = k;
  }
  // The first pixel's top bit is not stored, so it has to be zero: swap the ends if it is not.
  if (idx[0] > 7u) {
    let te = ea; ea = eb; eb = te; let tp = pa; pa = pb; pb = tp;
    for (var i = 0u; i < 16u; i++) { idx[i] = 15u - idx[i]; }
  }
  at = 0u; bits = array<u32, 4>(0u, 0u, 0u, 0u);
  put(64u, 7u);
  for (var c = 0u; c < 4u; c++) { put(ea[c], 7u); put(eb[c], 7u); }
  put(pa, 1u); put(pb, 1u);
  put(idx[0], 3u);
  for (var i = 1u; i < 16u; i++) { put(idx[i], 4u); }
  let o = job.base + id.y * job.rowWords + id.x * 4u;
  dst[o] = bits[0]; dst[o + 1u] = bits[1]; dst[o + 2u] = bits[2]; dst[o + 3u] = bits[3];
}
`;

export const BC5 = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> dst: array<u32>;
struct Job { blocksX: u32, blocksY: u32, rowWords: u32, base: u32 }
@group(0) @binding(2) var<uniform> job: Job;
fn half(v: array<f32, 16>) -> vec2u {
  var lo = 255.0; var hi = 0.0;
  for (var i = 0u; i < 16u; i++) { lo = min(lo, v[i]); hi = max(hi, v[i]); }
  let e0 = u32(round(hi)); let e1 = u32(round(lo));
  var w0 = e0 | (e1 << 8u); var w1 = 0u;
  if (e0 == e1) { return vec2u(w0, w1); }
  let span = f32(e0 - e1);
  for (var i = 0u; i < 16u; i++) {
    // 0 is the high end, 1 the low end, 2 to 7 the steps between.
    let s = u32(round(clamp((f32(e0) - v[i]) / span, 0.0, 1.0) * 7.0));
    var k = s + 1u;
    if (s == 0u) { k = 0u; } else if (s == 7u) { k = 1u; }
    let at = 16u + i * 3u;
    if (at < 32u) { w0 |= k << at; if (at > 29u) { w1 |= k >> (32u - at); } } else { w1 |= k << (at - 32u); }
  }
  return vec2u(w0, w1);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.blocksX || id.y >= job.blocksY) { return; }
  let top = textureDimensions(src) - 1u;
  var x: array<f32, 16>; var y: array<f32, 16>;
  for (var i = 0u; i < 16u; i++) {
    let t = textureLoad(src, min(id.xy * 4u + vec2u(i & 3u, i >> 2u), top), 0) * 255.0;
    x[i] = t.r; y[i] = t.g;
  }
  let a = half(x); let b = half(y);
  let o = job.base + id.y * job.rowWords + id.x * 4u;
  dst[o] = a.x; dst[o + 1u] = a.y; dst[o + 2u] = b.x; dst[o + 3u] = b.y;
}
`;

/**
 * ASTC, 4 x 4 pixels in 16 bytes, for phones: one pair of ends and a weight per pixel. Colour keeps its alpha (roughness,
 * or a leaf's cut) and has four steps between the ends; normals have no alpha and eight steps.
 * The bits, from the bottom: 11 how the weights are stored, 2 for one partition, 4 what the ends are, the ends with
 * 8 bits a value; and from the top, backwards, the weights (Khronos data format specification, chapter 23).
 */
export const ASTC = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> dst: array<u32>;
struct Job { blocksX: u32, blocksY: u32, rowWords: u32, base: u32 }
@group(0) @binding(2) var<uniform> job: Job;
override NORMAL: bool = false;
var<private> bits: array<u32, 4>;
fn put(at: u32, v: u32, n: u32) {
  let w = at >> 5u; let s = at & 31u;
  bits[w] |= v << s;
  if (s + n > 32u) { bits[w + 1u] |= v >> (32u - s); }
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.blocksX || id.y >= job.blocksY) { return; }
  let top = textureDimensions(src) - 1u;
  var px: array<vec4f, 16>;
  var mean = vec4f(0.0);
  for (var i = 0u; i < 16u; i++) {
    px[i] = textureLoad(src, min(id.xy * 4u + vec2u(i & 3u, i >> 2u), top), 0) * 255.0;
    // Same as BC5: the third part of a normal is not kept.
    if (NORMAL) { px[i] = vec4f(px[i].xy, 0.0, 0.0); }
    mean += px[i];
  }
  mean /= 16.0;
  var axis = vec4f(0.0); var far = -1.0;
  for (var i = 0u; i < 16u; i++) { let d = px[i] - mean; if (dot(d, d) > far) { far = dot(d, d); axis = d; } }
  for (var k = 0u; k < 4u; k++) {
    var next = vec4f(0.0);
    for (var i = 0u; i < 16u; i++) { let d = px[i] - mean; next += d * dot(d, axis); }
    let l = length(next);
    if (l < 1e-4) { break; }
    axis = next / l;
  }
  axis = select(vec4f(0.5), axis / max(length(axis), 1e-6), length(axis) > 1e-6);
  var lo = 1e9; var hi = -1e9;
  for (var i = 0u; i < 16u; i++) { let t = dot(px[i] - mean, axis); lo = min(lo, t); hi = max(hi, t); }
  var a = clamp(mean + axis * lo, vec4f(0.0), vec4f(255.0));
  var b = clamp(mean + axis * hi, vec4f(0.0), vec4f(255.0));
  let steps = select(3.0, 7.0, NORMAL);
  for (var pass_ = 0u; pass_ < 2u; pass_++) {
    let d = b - a; let dd = max(dot(d, d), 1e-4);
    var aa = 0.0; var ab = 0.0; var bb = 0.0; var ax = vec4f(0.0); var bx = vec4f(0.0);
    for (var i = 0u; i < 16u; i++) {
      let t = round(clamp(dot(px[i] - a, d) / dd, 0.0, 1.0) * steps) / steps;
      let s = 1.0 - t;
      aa += s * s; ab += s * t; bb += t * t; ax += px[i] * s; bx += px[i] * t;
    }
    let det = aa * bb - ab * ab;
    if (abs(det) < 1e-3) { break; }
    a = clamp((ax * bb - bx * ab) / det, vec4f(0.0), vec4f(255.0));
    b = clamp((bx * aa - ax * ab) / det, vec4f(0.0), vec4f(255.0));
  }
  var ea = vec4u(round(a)); var eb = vec4u(round(b));
  // The second end has to be the brighter one, or a decoder reads the pair as another kind.
  if (ea.x + ea.y + ea.z > eb.x + eb.y + eb.z) { let t = ea; ea = eb; eb = t; }
  let fa = vec4f(ea); let d = vec4f(eb) - fa; let dd = max(dot(d, d), 1e-4);
  bits = array<u32, 4>(0u, 0u, 0u, 0u);
  put(0u, select(0x42u, 0x53u, NORMAL), 11u);
  put(13u, select(12u, 8u, NORMAL), 4u);
  let parts = select(4u, 3u, NORMAL);
  for (var c = 0u; c < parts; c++) { put(17u + c * 16u, ea[c], 8u); put(25u + c * 16u, eb[c], 8u); }
  let wide = select(2u, 3u, NORMAL);
  for (var i = 0u; i < 16u; i++) {
    let w = u32(round(clamp(dot(px[i] - fa, d) / dd, 0.0, 1.0) * steps));
    for (var k = 0u; k < wide; k++) { put(127u - i * wide - k, (w >> k) & 1u, 1u); }
  }
  let o = job.base + id.y * job.rowWords + id.x * 4u;
  dst[o] = bits[0]; dst[o + 1u] = bits[1]; dst[o + 2u] = bits[2]; dst[o + 3u] = bits[3];
}
`;
