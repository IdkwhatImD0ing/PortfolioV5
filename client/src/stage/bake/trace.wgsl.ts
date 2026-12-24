import { COMMON } from "../wgsl/common";
import { CLOUD_ALBEDO, CLOUD_DEPTH } from "./light";

/** Records of the traced scene (see scene.ts, which writes them). */
export const TRI_WORDS = 12;
export const PLACED_WORDS = 16;
export const PAINT_WORDS = 12;
export const POINT_WORDS = 12;
export const PROBE_WORDS = 8;
/** Material numbers above the table. */
export const CLOUD_PAINT = 255;
/** Sizes of the sky picture. */
export const SKY_SIZE = 128;
export const NEIGHBOURS = 26;
/** Room for the levels of the upper tree and of one mesh's tree together. */
export const STACK = 96;

const HEAD = /* wgsl */ `
${COMMON}
struct Node { lmin: vec3f, left: u32, lmax: vec3f, right: u32, rmin: vec3f, p0: u32, rmax: vec3f, p1: u32 }
/** One corner and two edges. look: material in 8 bits, growth on it in 8, then 1 for a sheet seen from both sides. tint: rgb, 128 = unchanged. */
struct Tri { a: vec3f, look: u32, e1: vec3f, tint: u32, e2: vec3f, spare: u32 }
/** A placed mesh: rows that take the world into the mesh. */
struct Placed { r0: vec4f, r1: vec4f, r2: vec4f, root: u32, tint: u32, pad: vec2u }
struct Paint { base: vec3f, through: f32, top: vec3f, topAmount: f32, cover: f32, leaf: f32, pad: vec2f }
/** A spot on a surface. start: where its rays enter the tree (the world, or its own mesh alone). wanted: samples it gets. */
struct Spot { pos: vec3f, start: u32, normal: u32, firstPair: u32, pairs: u32, sun: u32, reach: f32, around: u32, wanted: u32, pad: u32 }
struct Probe { pos: vec3f, sun: u32, cell: f32, grid: u32, index: u32, pad: u32 }
struct Job { first: u32, count: u32, done: u32, samples: u32, total: u32, bounces: u32, world: u32, seed: u32, dim: vec4u, cellSize: vec4f }
@group(0) @binding(0) var<uniform> job: Job;
@group(0) @binding(1) var<storage, read> nodes: array<Node>;
@group(0) @binding(2) var<storage, read> tris: array<Tri>;
@group(0) @binding(3) var<storage, read> placed: array<Placed>;
@group(0) @binding(4) var<storage, read> paints: array<Paint>;
@group(0) @binding(5) var<storage, read> sky: array<vec4f>;

const LEAF = 0x80000000u;
const EXIT = 0xffffffffu;
const WORLD = 0xffffffffu;
const CLOUD = ${CLOUD_PAINT}u;

var<private> seed: u32;
/** PCG: whole numbers only, so every card draws the same samples. */
fn rnd() -> f32 {
  seed = seed * 747796405u + 2891336453u;
  let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u;
  return f32(((w >> 22u) ^ w) >> 8u) / 16777216.0;
}
fn scramble(a: u32, b: u32) -> u32 {
  var h = (a * 0x9e3779b1u) ^ ((b + 0x7f4a7c15u) * 0x85ebca77u);
  h = (h ^ (h >> 15u)) * 0xc2b2ae3du;
  return h ^ (h >> 13u);
}
fn direction16(v: u32) -> vec3f { return octDecode(vec2f(f32(v & 0xffffu), f32(v >> 16u)) / 65535.0); }

struct Hit { t: f32, tri: u32, placed: u32 }

/**
 * Follows a ray to the nearest surface, or to any surface when only that matters. \`start\` is the tree's root:
 * the world, whose leaves are placed meshes, or one mesh in its own space. Leaves let some rays pass.
 */
fn trace(from0: vec3f, dir0: vec3f, limit: f32, start: u32, inWorld: bool, any_: bool) -> Hit {
  var hit = Hit(limit, EXIT, WORLD);
  var stack: array<u32, ${STACK}>;
  var sp = 0u;
  var o = from0; var d = dir0;
  var inv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9));
  var inside = select(0u, WORLD, inWorld);
  var at = start;
  loop {
    var next = EXIT;
    if ((at & LEAF) == 0u) {
      let n = nodes[at];
      let a0 = (n.lmin - o) * inv; let a1 = (n.lmax - o) * inv;
      let b0 = (n.rmin - o) * inv; let b1 = (n.rmax - o) * inv;
      let an = min(a0, a1); let af = max(a0, a1);
      let bn = min(b0, b1); let bf = max(b0, b1);
      let ta = max(max(an.x, an.y), max(an.z, 0.0)); let ea = min(min(af.x, af.y), min(af.z, hit.t));
      let tb = max(max(bn.x, bn.y), max(bn.z, 0.0)); let eb = min(min(bf.x, bf.y), min(bf.z, hit.t));
      let l = ta <= ea * 1.0000003; let r = tb <= eb * 1.0000003;
      if (l && r) {
        let near = ta <= tb;
        next = select(n.right, n.left, near);
        stack[sp] = select(n.left, n.right, near); sp++;
      } else if (l) { next = n.left; } else if (r) { next = n.right; }
    } else if (inside == WORLD) {
      inside = at & 0x0fffffffu;
      let p = placed[inside];
      stack[sp] = EXIT; sp++;
      o = vec3f(dot(p.r0, vec4f(from0, 1.0)), dot(p.r1, vec4f(from0, 1.0)), dot(p.r2, vec4f(from0, 1.0)));
      d = vec3f(dot(p.r0.xyz, dir0), dot(p.r1.xyz, dir0), dot(p.r2.xyz, dir0));
      inv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9));
      next = p.root;
    } else {
      let first = at & 0x0fffffffu;
      let end = first + ((at >> 28u) & 7u) + 1u;
      for (var i = first; i < end; i++) {
        let t = tris[i];
        let p = cross(d, t.e2);
        let det = dot(t.e1, p);
        if (abs(det) < 1e-14) { continue; }
        let s = (o - t.a) / det;
        let u = dot(s, p);
        if (u < 0.0 || u > 1.0) { continue; }
        let q = cross(s, t.e1);
        let v = dot(d, q);
        if (v < 0.0 || u + v > 1.0) { continue; }
        let far = dot(t.e2, q);
        if (far <= 1e-4 || far >= hit.t) { continue; }
        let m = t.look & 255u;
        if (m == CLOUD) {
          if (any_ && rnd() < exp(-far * abs(d.y) * 6.0 / ${CLOUD_DEPTH.toFixed(1)})) { continue; }
        } else if (paints[m].leaf > 0.0 && rnd() > paints[m].cover) { continue; }
        hit = Hit(far, i, inside);
        if (any_) { return hit; }
      }
    }
    if (next == EXIT) {
      loop {
        if (sp == 0u) { return hit; }
        sp--;
        next = stack[sp];
        if (next != EXIT) { break; }
        inside = WORLD; o = from0; d = dir0;
        inv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9));
      }
    }
    at = next;
  }
}

struct Surface { normal: vec3f, back: bool, color: vec3f, through: f32, leaf: bool, cloud: bool }
fn surface(h: Hit, dir: vec3f) -> Surface {
  let t = tris[h.tri];
  let p = placed[h.placed];
  let l = cross(t.e1, t.e2);
  var n = normalize(p.r0.xyz * l.x + p.r1.xyz * l.y + p.r2.xyz * l.z);
  let back = dot(n, dir) > 0.0;
  let id = t.look & 255u;
  var s = Surface(n, back, vec3f(${CLOUD_ALBEDO.toFixed(2)}), 0.0, false, id == CLOUD);
  if (s.cloud) { return s; }
  let m = paints[id];
  let tint = unpack4x8unorm(t.tint).rgb * unpack4x8unorm(p.tint).rgb * 3.98;
  // What settles on level ground, as the page lays it, with its noise averaged out.
  let grown = smoothstep(0.2, 0.85, (f32((t.look >> 8u) & 255u) / 255.0 * 0.7 + smoothstep(0.35, 0.85, n.y) * 0.45) * m.topAmount) * step(0.001, m.topAmount);
  s.color = min(mix(m.base * tint, m.top, grown), vec3f(0.9));
  s.through = m.through; s.leaf = m.leaf > 0.0;
  if (back) { s.normal = -n; }
  return s;
}
fn cosine(n: vec3f, u: f32, v: f32) -> vec3f {
  let r = sqrt(u); let a = 2.0 * PI * v;
  return normalize(basis(n) * vec3f(r * cos(a), r * sin(a), sqrt(max(0.0, 1.0 - u))));
}
/** Sky towards a direction, times pi: 1 all over is a sky that gives open ground an irradiance of 1. */
fn skyAt(d: vec3f) -> vec3f {
  let e = vec2u(clamp(octEncode(d.xzy), vec2f(0.0), vec2f(0.9999)) * ${SKY_SIZE}.0);
  return sky[e.y * ${SKY_SIZE}u + e.x].rgb;
}

struct Light { sky: vec3f, sun: vec3f, near: f32, back: bool }
/** The sun is given a few degrees of spread: it moves while a spot is in view, and hard edges must not be baked. */
fn sunNear(sun: vec3f) -> vec3f {
  let r = 0.022 * sqrt(rnd()); let a = 2.0 * PI * rnd();
  return normalize(sun + basis(sun) * vec3f(r * cos(a), r * sin(a), 0.0));
}
/** What comes back along one ray, times pi. near = how far the first solid thing is. */
fn follow(from0: vec3f, dir0: vec3f, sun: vec3f) -> Light {
  var out = Light(vec3f(0.0), vec3f(0.0), 1e9, false);
  var o = from0; var d = dir0; var carry = vec3f(1.0);
  for (var b = 0u; b <= job.bounces; b++) {
    let h = trace(o, d, 6000.0, job.world, true, false);
    if (h.tri == EXIT) {
      if (d.y > 0.0) { out.sky += carry * skyAt(d); }
      else { out.sky += carry * ${CLOUD_ALBEDO.toFixed(2)}; out.sun += carry * ${CLOUD_ALBEDO.toFixed(2)} * sun.y; }
      break;
    }
    let s = surface(h, d);
    if (b == 0u && !s.cloud) {
      out.near = h.t;
      out.back = s.back && !s.leaf;
      if (out.back) { return out; }
    }
    // The inside of something solid is dark.
    if (s.back && !s.leaf && !s.cloud && ((tris[h.tri].look >> 16u) & 1u) == 0u) { break; }
    if (b == job.bounces) { break; }
    var p = o + d * h.t;
    let lift = 2e-3 + 2e-6 * length(p);
    var n = s.normal;
    let l = sunNear(sun);
    if (s.cloud) {
      // Light that lands on the cloud spreads through it and leaves from its top, less of it the deeper we look from.
      if (s.back) { carry *= exp(-h.t * abs(d.y) / ${CLOUD_DEPTH.toFixed(1)}); }
      n = select(n, -n, n.y < 0.0);
      p += vec3f(0.0, 0.05, 0.0);
    }
    var side = dot(n, l);
    var gives = s.color;
    if (side < 0.0) { gives *= s.through * 0.35; side = -side; }
    if (side > 0.0 && any(gives > vec3f(0.0))) {
      let q = p + n * lift * select(1.0, -1.0, dot(n, l) < 0.0);
      if (trace(q, l, 6000.0, job.world, true, true).tri == EXIT) { out.sun += carry * gives * side; }
    }
    carry *= s.color;
    if (s.leaf) {
      let share = 0.35 * s.through;
      carry *= 1.0 + share;
      if (rnd() < share / (1.0 + share)) { n = -n; }
    }
    // Dim paths are mostly dropped and the ones kept count for more: the same sum for half the rays.
    if (b > 0u) {
      let keep = min(1.0, 4.0 * max(carry.r, max(carry.g, carry.b)));
      if (rnd() >= keep) { break; }
      carry /= keep;
    }
    o = p + n * lift;
    d = cosine(n, rnd(), rnd());
  }
  return out;
}
`;

const SPOTS = /* wgsl */ `
@group(1) @binding(0) var<storage, read> spots: array<Spot>;
/** For each spot the other two corners of every triangle it is part of. */
@group(1) @binding(1) var<storage, read> pairs: array<vec2u>;
/** sky + how many samples counted; sun + openness */
@group(1) @binding(2) var<storage, read_write> result: array<vec4f>;

struct Origin { pos: vec3f, normal: vec3f }
/**
 * A point of the patch around a spot, likelier near the spot: a vertex speaks for the part of the triangles
 * it is blended over, so its light has to be the average there and not that of one lucky or buried point.
 */
fn origin(s: Spot) -> Origin {
  let n = direction16(s.normal);
  if (s.pairs == 0u) { return Origin(s.pos + n * 0.004, n); }
  let pair = pairs[s.firstPair + min(s.pairs - 1u, u32(rnd() * f32(s.pairs)))];
  let a = spots[pair.x]; let b = spots[pair.y];
  let e = -log(vec4f(rnd(), rnd(), rnd(), rnd()) + 1e-6);
  let w = vec3f(e.x + e.y, e.z, e.w) / (e.x + e.y + e.z + e.w);
  let p = s.pos * w.x + a.pos * w.y + b.pos * w.z;
  return Origin(p, normalize(n * w.x + direction16(a.normal) * w.y + direction16(b.normal) * w.z + n * 1e-3));
}
fn closes(t: f32, reach: f32) -> f32 { return sat(1.0 - sq(t / reach)); }

/** All light for spots that keep their own. */
@compute @workgroup_size(64) fn gather(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.count) { return; }
  let at = job.first + id.x;
  let s = spots[at];
  let sun = direction16(s.sun);
  let turn = scramble(at, 77u);
  let shift = vec2f(f32(turn & 0xffffu), f32(turn >> 16u)) / 65536.0;
  var a = vec4f(0.0); var b = vec4f(0.0);
  for (var i = 0u; i < job.samples; i++) {
    let k = job.done + i;
    if (k >= s.wanted) { break; }
    seed = scramble(at + job.seed, k);
    let g = origin(s);
    let uv = fract(vec2f((f32(k) + 0.5) / f32(s.wanted), f32(k) * 0.6180339887) + shift);
    let l = follow(g.pos + g.normal * (0.004 + 2e-6 * length(g.pos)), cosine(g.normal, uv.x, uv.y), sun);
    if (l.back) { continue; }
    a += vec4f(l.sky, 1.0);
    b += vec4f(l.sun, 1.0 - closes(l.near, s.reach));
  }
  result[at * 2u] += a; result[at * 2u + 1u] += b;
}

/** Only how closed in a spot is, for everything else. */
@compute @workgroup_size(64) fn enclose(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.count) { return; }
  let at = job.first + id.x;
  let s = spots[at];
  let turn = scramble(at, 78u);
  let shift = vec2f(f32(turn & 0xffffu), f32(turn >> 16u)) / 65536.0;
  var counted = 0.0; var open = 0.0;
  let lift = 0.0027 * s.reach + 1e-5;
  for (var i = 0u; i < job.samples; i++) {
    let k = job.done + i;
    if (k >= s.wanted) { break; }
    seed = scramble(at + job.seed, k);
    let g = origin(s);
    let uv = fract(vec2f((f32(k) + 0.5) / f32(s.wanted), f32(k) * 0.6180339887) + shift);
    var d = cosine(g.normal, uv.x, uv.y);
    // Foliage takes light from all around.
    if (s.around != 0u) { let z = uv.x * 2.0 - 1.0; let r = sqrt(max(0.0, 1.0 - z * z)); d = vec3f(r * cos(2.0 * PI * uv.y), z, r * sin(2.0 * PI * uv.y)); }
    let h = trace(g.pos + select(g.normal, d, s.around != 0u) * lift, d, s.reach, s.start, s.start == job.world, false);
    if (h.tri == EXIT) { counted += 1.0; open += 1.0; continue; }
    let t = tris[h.tri];
    let leaf = (t.look & 255u) != CLOUD && paints[t.look & 255u].leaf > 0.0;
    let l = cross(t.e1, t.e2);
    var facing = dot(l, d);
    if (s.start == job.world) { let p = placed[h.placed]; facing = dot(p.r0.xyz * l.x + p.r1.xyz * l.y + p.r2.xyz * l.z, d); }
    if ((t.look & 255u) == CLOUD) { counted += 1.0; open += 1.0; continue; }
    if (facing > 0.0 && !leaf) { continue; }
    counted += 1.0; open += 1.0 - closes(h.t, s.reach);
  }
  result[at * 2u] += vec4f(0.0, 0.0, 0.0, counted); result[at * 2u + 1u] += vec4f(0.0, 0.0, 0.0, open);
}
`;

const PROBES = /* wgsl */ `
@group(1) @binding(0) var<storage, read_write> probes: array<Probe>;
/** per probe: sky level + samples that counted, sun level + samples taken, then the lean of r, g, b for sky and sun (sums) */
@group(1) @binding(1) var<storage, read_write> sums: array<vec4f>;
@group(1) @binding(2) var<storage, read_write> sight: array<f32>;
fn sphere(u: f32, v: f32) -> vec3f {
  let z = 1.0 - 2.0 * u; let r = sqrt(max(0.0, 1.0 - z * z));
  return vec3f(r * cos(2.0 * PI * v), z, r * sin(2.0 * PI * v));
}
/** A probe inside something steps out through the nearest wall; one that touches a wall steps back from it. */
@compute @workgroup_size(64) fn settle(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.count) { return; }
  let at = job.first + id.x;
  var p = probes[at];
  for (var turn = 0u; turn < 2u; turn++) {
    seed = scramble(at, turn + 5u);
    let shift = vec2f(rnd(), rnd());
    var backs = 0.0; var wall = 1e9; var out = vec3f(0.0); var near = 1e9; var front = vec3f(0.0);
    for (var i = 0u; i < 128u; i++) {
      let uv = fract(vec2f((f32(i) + 0.5) / 128.0, f32(i) * 0.6180339887) + shift);
      let d = sphere(uv.x, uv.y);
      let h = trace(p.pos, d, p.cell * 4.0, job.world, true, false);
      if (h.tri == EXIT) { continue; }
      let s = surface(h, d);
      if (s.leaf || s.cloud) { continue; }
      if (s.back) { backs += 1.0; if (h.t < wall) { wall = h.t; out = d; } }
      else if (h.t < near) { near = h.t; front = d; }
    }
    if (backs > 32.0) { if (wall < p.cell * 0.9) { p.pos += out * (wall + 0.06 * p.cell); } }
    else if (near < 0.12 * p.cell) { p.pos -= front * (0.12 * p.cell - near); }
  }
  probes[at].pos = p.pos;
}
@compute @workgroup_size(64) fn gather(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.count) { return; }
  let at = job.first + id.x;
  let p = probes[at];
  let sun = direction16(p.sun);
  let turn = scramble(at, 79u);
  let shift = vec2f(f32(turn & 0xffffu), f32(turn >> 16u)) / 65536.0;
  var s: array<vec4f, 8>;
  for (var i = 0u; i < job.samples; i++) {
    let k = job.done + i;
    seed = scramble(at + job.seed, k + 9000u);
    let uv = fract(vec2f((f32(k) + 0.5) / f32(job.total), f32(k) * 0.6180339887) + shift);
    let d = sphere(uv.x, uv.y);
    let l = follow(p.pos, d, sun);
    s[1].w += 1.0;
    if (l.back) { continue; }
    s[0] += vec4f(l.sky, 1.0);
    s[1] += vec4f(l.sun, 0.0);
    for (var c = 0u; c < 3u; c++) { s[2u + c] += vec4f(d * l.sky[c], 0.0); s[5u + c] += vec4f(d * l.sun[c], 0.0); }
  }
  for (var i = 0u; i < 8u; i++) { sums[at * 8u + i] += s[i]; }
}
/** How far each probe can see towards the places of its 26 neighbours, as a part of the way. */
@compute @workgroup_size(64) fn look(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.count) { return; }
  let at = job.first + id.x;
  let p = probes[at];
  seed = scramble(at, 3u);
  let i = at - job.first + job.done;
  var k = 0u;
  let here = vec3u(i % job.dim.x, (i / job.dim.x) % job.dim.y, i / (job.dim.x * job.dim.y));
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    if (x == 0 && y == 0 && z == 0) { continue; }
    let there = vec3i(here) + vec3i(x, y, z);
    var part = 0.0;
    if (all(there >= vec3i(0)) && all(there < vec3i(job.dim.xyz))) {
      let q = probes[at + u32(there.x - i32(here.x) + i32(job.dim.x) * (there.y - i32(here.y) + i32(job.dim.y) * (there.z - i32(here.z))))].pos;
      let d = q - p.pos; let len = length(d);
      let h = trace(p.pos, d / len, len, job.world, true, false);
      part = select(sat(h.t / len), 1.0, h.tri == EXIT);
    }
    sight[at * ${NEIGHBOURS}u + k] = part;
    k++;
  } } }
}
`;

export const SPOT_CODE = HEAD + SPOTS;
export const PROBE_CODE = HEAD + PROBES;
