// The shape of the mountains as one function: negative inside the stone, positive in the air.
//
// A mountain is one lump whose parts melt into each other (massAt). Joints and beds run right through it, waving a
// little, the same planes for every block: along them the stone has cracked, blocks stand a little proud or a little
// back, whole beds make ledges and a few great joints have worn into chimneys. Weather rounds the lips. Nothing is
// ever a separate box, so nothing can lean its own way or hang in the air.
// Only the sign has to be right (the mesher halves its way to the surface).

struct Body {
  origin: vec3f, seed: u32,
  axis: vec2f, lean: vec2f,
  // how far joints lie apart: upright set u, upright set v, spare, beds
  size: vec4f,
  // how far blocks stand apart, how far the outline wanders, warp of the joints, how much of the great story (storyAt)
  habit: vec4f,
  // ground: the rock it lies on; how deep cracks are, facets, height of the story's tiers
  edge: vec4f,
  scale: f32, cell: f32, kind: u32, shear: f32,
  prims: vec2u, cuts: vec2u,
  // how far heads slope with the outline, the ground that lies on it (its body + 1)
  follow: f32, ground: f32,
  // the colour of its stone: minus cold and plus warm, darker or lighter
  warm: f32, light: f32,
}
// A part of the outline: a rounded box seen from above with a top, and how fast it widens below.
struct Prim {
  at: vec2f, ext: vec2f,
  axis: vec2f, radius: f32, skirt: f32,
  // height at both ends of the long side, how much the rim drops, how much tops differ
  top: vec4f,
  // how much the sides differ, whether ground lies on top, how far in the rim's drop reaches, how deep gullies cut
  side: vec4f,
}
// What people cut into the rock: seats for buildings, the channel of the stair, a dressed face.
struct Cut { kind: u32, p0: f32, p1: f32, p2: f32, a: vec4f, b: vec4f, c: vec4f }

@group(0) @binding(0) var<storage, read> bodies: array<Body>;
@group(0) @binding(1) var<storage, read> prims: array<Prim>;
@group(0) @binding(2) var<storage, read> cuts: array<Cut>;

fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn sq0(x: f32) -> f32 { return x * x; }
fn h1(x: u32) -> u32 {
  let v = x * 747796405u + 2891336453u;
  let w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (w >> 22u) ^ w;
}
fn mixh(a: u32, b: i32) -> u32 { return h1(a ^ (bitcast<u32>(b) * 0x9E3779B9u + 0x7F4A7C15u)); }
fn rnd(h: u32, k: u32) -> f32 { return f32(h1(h + k * 0x9E3779B9u) >> 8u) / 16777216.0; }
fn cellHash(i: vec3i, seed: u32) -> u32 {
  return h1((bitcast<u32>(i.x) * 73856093u) ^ (bitcast<u32>(i.y) * 19349663u) ^ (bitcast<u32>(i.z) * 83492791u) ^ seed);
}

fn slope(h: u32, f: vec3f) -> vec3f {
  // Three independent gradients out of one hash.
  let a = vec3f(f32(h & 1023u), f32((h >> 10u) & 1023u), f32((h >> 20u) & 1023u)) / 511.5 - 1.0;
  let g = h1(h);
  let b = vec3f(f32(g & 1023u), f32((g >> 10u) & 1023u), f32((g >> 20u) & 1023u)) / 511.5 - 1.0;
  return vec3f(dot(a, f), dot(b, f), dot(vec3f(a.y, b.x, a.z), vec3f(f.x, -f.y, f.z)));
}
/** Three smooth noises at once, each about -0.7 to 0.7. */
fn noise3(p: vec3f, seed: u32) -> vec3f {
  let i = vec3i(floor(p));
  let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  var c: array<vec3f, 8>;
  for (var k = 0u; k < 8u; k++) {
    let o = vec3i(i32(k & 1u), i32((k >> 1u) & 1u), i32(k >> 2u));
    c[k] = slope(cellHash(i + o, seed), f - vec3f(o));
  }
  return mix(mix(mix(c[0], c[1], u.x), mix(c[2], c[3], u.x), u.y), mix(mix(c[4], c[5], u.x), mix(c[6], c[7], u.x), u.y), u.z);
}
fn noise1(p: vec3f, seed: u32) -> f32 { return noise3(p, seed).x; }
/** 0 to 1, mostly in the middle. */
fn soft(p: vec3f, seed: u32) -> f32 { return sat(noise3(p, seed).x * 0.9 + 0.5); }

/** Broken stone: space falls into lumps, each lump's face is a plane with its own tilt. About -0.5 to 0.5. */
fn facets(p: vec3f, seed: u32) -> f32 {
  let i = vec3i(floor(p - 0.5));
  var best = 9.0; var at = vec3f(0.0); var id = 0u;
  for (var k = 0u; k < 8u; k++) {
    let o = i + vec3i(i32(k & 1u), i32((k >> 1u) & 1u), i32(k >> 2u));
    let h = cellHash(o, seed);
    let c = vec3f(o) + 0.15 + 0.7 * vec3f(rnd(h, 1u), rnd(h, 2u), rnd(h, 3u));
    let d = distance(p, c);
    if (d < best) { best = d; at = p - c; id = h; }
  }
  let n = normalize(vec3f(rnd(id, 4u), rnd(id, 5u), rnd(id, 6u)) * 2.0 - 1.0 + 1e-3);
  return dot(at, n) * 0.8 + (rnd(id, 7u) - 0.5) * 0.35;
}

/** Cuts a line into uneven lengths. Returns the piece's number and its two ends. */
fn line(k: f32, seed: u32, jitter: f32) -> f32 { return k + (rnd(mixh(seed, i32(k)), 1u) - 0.5) * jitter; }
fn part(x: f32, seed: u32, jitter: f32) -> vec3f {
  let k = floor(x);
  let a = line(k, seed, jitter);
  let b = line(k + 1.0, seed, jitter);
  if (x < a) { return vec3f(k - 1.0, line(k - 1.0, seed, jitter), a); }
  if (x >= b) { return vec3f(k + 1.0, b, line(k + 2.0, seed, jitter)); }
  return vec3f(k, a, b);
}
/** The same for a length of n pieces whose ends stay put. */
fn lineN(k: f32, n: f32, seed: u32) -> f32 {
  if (k <= 0.0) { return 0.0; }
  if (k >= n) { return n; }
  return line(k, seed, 0.6);
}
fn partN(x: f32, n: f32, seed: u32) -> vec3f {
  let k = clamp(floor(x), 0.0, n - 1.0);
  let a = lineN(k, n, seed);
  let b = lineN(k + 1.0, n, seed);
  if (x < a) { return vec3f(k - 1.0, lineN(k - 1.0, n, seed), a); }
  if (x >= b && k + 1.0 < n) { return vec3f(k + 1.0, b, lineN(k + 2.0, n, seed)); }
  return vec3f(k, a, b);
}
fn smax(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / max(k, 1e-4);
  return max(a, b) + h * h * k * 0.25;
}
fn boxDistance(q: vec2f, ext: vec2f) -> f32 {
  let e = abs(q) - ext;
  return length(max(e, vec2f(0.0))) + min(max(e.x, e.y), 0.0);
}

fn smin(a: f32, b: f32, k: f32) -> f32 { return -smax(-a, -b, k); }

/** The whole mountain as one lump: metres to its skin (minus = inside), the way to the rim, whether soil lies there, how
 * thick the part is one stands in, how far one stands under its top. */
struct Mass { d: f32, side: f32, soil: bool, thick: f32, under: f32 }
/**
 * `at` = the point of the plan, y = its height, h = how this stretch differs from the next. Parts melt into each other.
 * With a story, heads are asked at `head` (the middle of the column, so they step) and stand `drop` metres lower;
 * `go` = how much of the story is told here.
 */
fn massAt(b: Body, at: vec2f, y: f32, h: vec2f, head: vec2f, drop: f32, go: f32) -> Mass {
  let s = b.scale;
  var best = Mass(1e5, 1e5, false, 1.0, 0.0);
  var high = -1e9;
  let told = b.habit.w > 0.0;
  let n = noise3(vec3f(at.x, 0.0, at.y) / (24.0 * s), b.seed + 41u);
  let rib = noise3(vec3f(at.x, y * 0.06, at.y) / (8.5 * s), b.seed + 43u);
  let shift = n.x * 9.0 * b.habit.y * s + (rib.x * 1.7 + abs(rib.y) * 1.5 * b.follow) * s;
  for (var i = 0u; i < b.prims.y; i++) {
    let m = prims[b.prims.x + i];
    let seed = h1(b.seed + i * 977u);
    let r = at - m.at;
    let q = vec2f(dot(r, m.axis), dot(r, vec2f(-m.axis.y, m.axis.x)));
    let d = boxDistance(q, m.ext) - m.radius + shift + (h.x - 0.5) * m.side.x;
    let level = mix(m.top.x, m.top.y, sat(q.x / max(2.0 * m.ext.x, 0.01) + 0.5));
    // Far towers stay broad to the top; a mere cone reads as a tent.
    let dome = m.side.z * mix(1.0, 0.55, smoothstep(0.5, 0.7, b.follow));
    var over = d;
    if (told) {
      let r1 = head - m.at;
      over = boxDistance(vec2f(dot(r1, m.axis), dot(r1, vec2f(-m.axis.y, m.axis.x))), m.ext) - m.radius + shift + (h.x - 0.5) * m.side.x;
    }
    let rim = sat(1.0 + over / dome);
    var t = level - m.top.z * rim * rim * (0.35 + 0.65 * rim) - m.top.w * mix(0.25, 1.0, rim) * (0.75 * pow(h.y, 1.5) + 0.8 * abs(n.y)) - abs(rib.y) * 7.0 * s * b.follow * rim;
    t -= drop * mix(0.35, 1.0, rim);
    // Gullies: two lines across it where the stone has gone. They notch the crest and run on down the wall.
    var cleft = 0.0;
    for (var g = 0u; g < 2u; g++) {
      let half0 = m.ext.x + m.radius;
      let line0 = q.x - (rnd(seed, 60u + g) - 0.5) * 1.5 * half0 + (rnd(seed, 62u + g) - 0.5) * 1.2 * q.y + n.z * 0.35 * half0;
      let wide = half0 * (0.10 + 0.16 * rnd(seed, 64u + g));
      let deep = m.side.w * (0.3 + 0.7 * rnd(seed, 66u + g)) * smoothstep(wide, 0.0, abs(line0)) * mix(0.55, 1.0, rim);
      t -= deep;
      cleft += min(deep * 0.22, 0.4 * wide);
    }
    // The blocks stand back from this by about as much as it is let out here.
    let wall = d + cleft - 1.9 * s - 0.01 * m.skirt * max(t - y, 0.0);
    let steep = 1.9 * m.top.z / max(dome, 0.1);
    let cap = (y - t) / sqrt(1.0 + steep * steep) - 0.8 * s;
    let f = smax(wall, cap, mix(2.4, 1.0, go) * s);
    if (f < best.d) { best.thick = m.radius + min(m.ext.x, m.ext.y) + 0.01 * m.skirt * max(t - y, 0.0); best.under = level - y; }
    // Whoever stands highest here says whether soil lies on it.
    let stands = t - 100.0 * max(d, 0.0) / m.skirt;
    if (stands > high) { high = stands; best.side = d; best.soil = m.side.y > 0.0; }
    best.d = select(smin(best.d, f, 3.6 * s), f, i == 0u);
  }
  return best;
}
/** How far a point of the plan lies from the rim of a ground body (minus = on it). */
fn rimAt(b: Body, at: vec2f) -> f32 {
  var best = 1e5;
  let shift = noise1(vec3f(at.x, 0.0, at.y) / (24.0 * b.scale), b.seed + 41u) * 9.0 * b.habit.y * b.scale;
  for (var i = 0u; i < b.prims.y; i++) {
    let m = prims[b.prims.x + i];
    let r = at - m.at;
    best = min(best, boxDistance(vec2f(dot(r, m.axis), dot(r, vec2f(-m.axis.y, m.axis.x))), m.ext) - m.radius + shift);
  }
  return best;
}

/** Height of the soil, and how far a point is from where the soil ends (minus = on it). */
fn soilAt(b: Body, p: vec3f) -> vec2f {
  let lump = noise1(vec3f(p.x, 3.0, p.z) / 15.0, b.seed) * 1.1 + noise1(vec3f(p.x, 9.0, p.z) / 5.0, b.seed) * 0.34 + noise1(vec3f(p.x, 1.0, p.z) / 1.7, b.seed) * 0.13;
  let e = rimAt(b, p.xz) + noise1(vec3f(p.x, 5.0, p.z) / 11.0, b.seed + 2u) * 5.0;
  var g = b.origin.y + lump * b.habit.x;
  for (var i = 0u; i < b.cuts.y; i++) {
    let c = cuts[b.cuts.x + i];
    if (c.kind == 10u) {
      // Pond: a hollow with a wandering shore. a = centre xz, ext size; p0 = water level, p1 = depth.
      let q = (p.xz - c.a.xy) / c.a.zw;
      let wander = noise1(vec3f(p.x, 0.0, p.z) / 13.0, 91u) * 0.26 + noise1(vec3f(p.x, 7.0, p.z) / 4.5, 92u) * 0.07;
      let shore = (length(q) - 1.0 + wander) * min(c.a.z, c.a.w);
      g = mix(g, c.p0 + 0.35 + lump * 0.25, smoothstep(9.0, 1.0, shore));
      g -= 0.35 * smoothstep(1.4, 0.0, shore) + c.p1 * smoothstep(0.0, -5.0, shore);
    } else if (c.kind == 11u) {
      // Kept under something people built. a = centre xz, ext size; p0 = height.
      let d = boxDistance(p.xz - c.a.xy, c.a.zw);
      g = mix(c.p0, g, smoothstep(0.0, c.p1, d));
    }
  }
  return vec2f(g, e);
}

struct Stone { f: f32, column: u32, block: u32, depth: f32, broken: f32, rim: f32, fresh: f32, slab: u32 }

/** Between the numbers in v, most often the first. */
fn few(r: f32, v: vec4f) -> f32 { return select(select(select(v.w, v.z, r < 0.82), v.y, r < 0.58), v.x, r < 0.30); }

/** One set of joints or beds that runs through the whole mountain: great ones, and lesser ones between them. */
struct Joint { great: i32, small: i32, lo: f32, hi: f32, near: f32, line: i32, nearGreat: f32, greatLine: i32 }
fn joints(x: f32, wide: f32, seed: u32, split: vec4f) -> Joint {
  let g = part(x / wide, seed, 0.9);
  let n = few(rnd(mixh(seed, i32(g.x)), 3u), split);
  let c = partN((x / wide - g.y) / (g.z - g.y) * n, n, mixh(seed + 5u, i32(g.x)));
  let lo = mix(g.y, g.z, c.y / n) * wide;
  let hi = mix(g.y, g.z, c.z / n) * wide;
  let low = x - lo < hi - x;
  let k = i32(g.x) * 8 + i32(c.x) + select(1, 0, low);
  let gl = x - g.y * wide < g.z * wide - x;
  return Joint(i32(g.x), i32(g.x) * 8 + i32(c.x), lo, hi, min(x - lo, hi - x), select(k, (i32(g.x) + 1) * 8, !low && c.x + 1.0 >= n), min(x - g.y * wide, g.z * wide - x), i32(g.x) + select(1, 0, gl));
}
/** A crack with worn lips: deepest on the joint, rounded where it meets the face. */
fn crack(near: f32, wide: f32, deep: f32) -> f32 { let k = sat(1.0 - near / wide); return deep * k * k; }

/** A great slab: the stretch between two deep joints. They lie on some of the great joints only, so their spacing is uneven. */
struct Slab { id: i32, lo: f32, hi: f32, near: f32, line: i32 }
fn deepJoint(k: i32, seed: u32) -> bool { return (k & 3) == 0 || rnd(mixh(seed + 77u, k), 5u) < 0.30; }
fn slab(x: f32, wide: f32, seed: u32) -> Slab {
  let g = i32(part(x / wide, seed, 0.9).x);
  var a = g;
  var c = g + 1;
  for (var i = 0; i < 3; i++) {
    if (!deepJoint(a, seed)) { a--; }
    if (!deepJoint(c, seed)) { c++; }
  }
  let lo = line(f32(a), seed, 0.9) * wide;
  let hi = line(f32(c), seed, 0.9) * wide;
  return Slab(a, lo, hi, min(x - lo, hi - x), select(c, a, x - lo < hi - x));
}
/** 0 where people have built or soil lies and the mountain has to stay as it is, 1 where it may do what it likes. */
fn freeAt(b: Body, p: vec3f, soil: vec2f) -> f32 {
  var free = 1.0;
  if (b.ground > 0.0) { free = max(max(smoothstep(0.5, 6.0, soil.y), smoothstep(4.0, 18.0, b.origin.y - p.y)), smoothstep(2.0, 7.0, p.y - soil.x)); }
  for (var i = 0u; i < b.cuts.y; i++) {
    let c = cuts[b.cuts.x + i];
    if (c.kind == 1u) {
      let r = p.xz - c.a.xy;
      let d = boxDistance(vec2f(dot(r, c.b.xy), dot(r, vec2f(-c.b.y, c.b.x))), c.a.zw);
      free = min(free, max(smoothstep(0.8, 5.0, d), smoothstep(2.2, 9.0, c.p0 - p.y)));
    } else if (c.kind == 14u) {
      // A built way: a = both ends (xz), b = the ground under them; p0 = how far to each side, p1 = how deep it stays.
      let ab = c.a.zw - c.a.xy;
      let t = sat(dot(p.xz - c.a.xy, ab) / max(dot(ab, ab), 0.01));
      let d = distance(p.xz, c.a.xy + ab * t);
      free = min(free, max(smoothstep(c.p0, c.p0 + 5.0, d), smoothstep(c.p1, c.p1 + 12.0, mix(c.b.x, c.b.y, t) - p.y)));
    } else if (c.kind == 15u) {
      // A wall people have built against. a = middle and half height, b = half its width along x and z; p0 = how softly
      // it ends, p1 = how much is told there all the same.
      let q = abs(p - c.a.xyz) - vec3f(c.b.x, c.a.w, c.b.y);
      free = min(free, max(c.p1, smoothstep(0.0, c.p0, length(max(q, vec3f(0.0))))));
    }
  }
  return free * b.habit.w;
}

/** soil = height of the ground on top and the way to its edge; y far down where there is none. */
fn columns(b: Body, p0: vec3f, soil: vec2f) -> Stone {
  let s = b.scale;
  // What carries ground, stairs or a bridge keeps its head whole.
  let free = select(1.0, smoothstep(0.5, 5.0, b.origin.y - p0.y), b.ground > 0.0);
  // Joints and beds wave a little, the same way for every block they pass.
  let p = p0 + (noise3(p0 / (46.0 * s), b.seed) * 3.2 + noise3(p0 / (13.0 * s), b.seed + 5u) * 1.1 + noise3(p0 / (3.6 * s), b.seed + 6u) * 0.24) * s * b.habit.z;
  let w = p.xz - b.lean * (p.y - b.origin.y);
  let r = w - b.origin.xz;
  let across = vec2f(-b.axis.y, b.axis.x);
  var u = vec2f(dot(r, b.axis), dot(r, across));
  u.x += b.shear * u.y;
  let S = b.size * s;
  let dip = (vec2f(rnd(b.seed, 90u), rnd(b.seed, 91u)) - 0.5) * 0.20;
  let yl = p.y + dot(r, dip);
  let ju = joints(u.x, S.x * 2.3, b.seed ^ 0x51u, vec4f(3.0, 2.0, 4.0, 1.0));
  let jv = joints(u.y, S.y * 1.9, b.seed ^ 0x52u, vec4f(3.0, 2.0, 5.0, 1.0));
  let jb = joints(yl, S.w * 2.4, b.seed ^ 0x77u, vec4f(2.0, 3.0, 1.0, 4.0));

  // Names of the great column, the small one in it, and their blocks.
  let G = mixh(mixh(b.seed, ju.great), jv.great + 977);
  let C = mixh(mixh(b.seed + 3u, ju.small), jv.small + 977);
  let GB = mixh(G, jb.great + 101);
  let CB = mixh(C, jb.small + 211);
  let bed = mixh(b.seed + 9u, jb.great);

  // The lump, asked half way to the middle of the column: its faces lie along the joints and step where they meet.
  let mid = 0.5 * vec2f(ju.lo + ju.hi, jv.lo + jv.hi);
  let plan = vec2f(mid.x - b.shear * mid.y, mid.y);
  let center = b.origin.xz + b.axis * plan.x + across * plan.y;
  // The story of the wall: slabs between deep joints, tiers between great beds. In each such field the stone has either
  // stayed, or stands proud, or has fallen away and left a clean face; soft beds are eaten back under hard ones.
  let go = select(0.0, freeAt(b, p0, soil), b.habit.w > 0.0);
  var ask = mix(w, center, 0.5);
  var drop = 0.0;
  var big = 0.0;
  var split = 0.0;
  var fresh = 0.0;
  var plain = 1.0;
  var chock = vec4f(0.0);
  var lips = 0.0;
  var M = G;
  if (go > 0.0) {
    let su = slab(u.x, S.x * 2.3, b.seed ^ 0x51u);
    let sv = slab(u.y, S.y * 1.9, b.seed ^ 0x52u);
    M = mixh(mixh(b.seed + 61u, su.id), sv.id + 977);
    let tier = b.edge.w * s;
    // No bed runs level through the whole mountain: each slab has slipped, and its edge breaks up and down.
    let ys = yl + 0.6 * tier * (rnd(M, 9u) - 0.5) + (noise1(p0 / (8.5 * s), b.seed + 71u) * 2.6 + noise1(p0 / (2.8 * s), b.seed + 72u) * 0.8) * s;
    let jt = part(ys / tier, b.seed ^ 0x78u, 0.6);
    let lo = jt.y * tier;
    let hi = jt.z * tier;
    let F = mixh(M, i32(jt.x) + 57);
    let r = rnd(F, 1u);
    // Buttress by buttress, then field by field.
    big = 6.5 * pow(rnd(M, 2u), 1.6) - 1.8;
    if (r < 0.36) { fresh = 1.0; big += 2.0 + 6.0 * rnd(F, 2u); } else if (r > 0.72) { big -= 1.0 + 4.0 * rnd(F, 2u); } else { big += 1.4 * rnd(F, 2u); }
    // Faces lean, one out, the next one back.
    big += (rnd(F, 3u) - 0.5) * 0.30 * (ys - 0.5 * (lo + hi));
    // Now and then a slanting joint has let a wedge go.
    let across0 = u.x - 0.5 * (su.lo + su.hi) + u.y - 0.5 * (sv.lo + sv.hi);
    let slant = ys - mix(lo, hi, 0.35 + 0.3 * rnd(F, 4u)) - select(-1.3, 1.3, rnd(F, 5u) < 0.5) * across0;
    if (rnd(F, 6u) < 0.34 && slant > 0.0) { big += 1.6 + 3.6 * rnd(F, 7u); fresh = max(fresh, step(0.45, rnd(F, 8u))); }
    // The soft bed at the head of a tier.
    let soften = mixh(b.seed + 63u, i32(jt.x));
    big += (0.4 + 4.6 * pow(rnd(soften, 1u), 1.3)) * (0.3 + 0.7 * rnd(F, 9u)) * sat(1.9 * soft(p0 / (10.0 * s), b.seed + 73u) - 0.35) * exp(-(hi - ys) / (2.2 * s));
    // Deep joints: narrow here, a chimney there, with a stone stuck in it.
    let du = mixh(b.seed + 31u, su.line);
    let dv = mixh(b.seed + 32u, sv.line);
    let hollow = 0.35 + 1.1 * soft(vec3f(p0.x, p0.y * 0.7, p0.z) / (19.0 * s), b.seed + 64u);
    let wu = 1.0 + 3.4 * rnd(du, 1u);
    let wv = 1.0 + 3.4 * rnd(dv, 1u);
    split = crack(su.near / s, wu, (2.0 + 9.0 * rnd(du, 1u)) * hollow) + crack(sv.near / s, wv, (2.0 + 9.0 * rnd(dv, 1u)) * hollow);
    let first = su.near < sv.near;
    let wide = select(wv, wu, first);
    let jc = part(ys / (15.0 * s), select(dv, du, first), 0.9);
    let hc = mixh(select(dv, du, first), i32(jc.x));
    if (rnd(hc, 1u) < 0.07 && wide > 2.2) { chock = vec4f(min(su.near, sv.near) / s, (ys / s - 7.5 * (jc.y + jc.z)), wide * (0.8 + 0.7 * rnd(hc, 2u)), 1.0); }
    // Corners do not last: the lips of a slab are broken back, here more, there less.
    let chip = 0.25 + 1.25 * soft(p0 / (8.0 * s), b.seed + 69u);
    lips = (crack(min(su.near, sv.near) / s, 4.6, 2.3) + crack(min(hi - ys, ys - lo) / s, 3.4, 1.5)) * chip;
    drop = 11.0 * pow(rnd(M, 10u), 1.6) * s;
    plain = mix(0.50, 1.10, smoothstep(0.36, 0.62, soft(p0 / (36.0 * s), b.seed + 66u)));
    fresh *= go;
    let slabMid = 0.5 * vec2f(su.lo + su.hi, sv.lo + sv.hi);
    let slabAt = b.origin.xz + b.axis * (slabMid.x - b.shear * slabMid.y) + across * slabMid.y;
    ask = mix(ask, mix(w, slabAt, 0.3), fresh);
    plain = mix(1.0, plain * mix(1.0, 0.58, fresh), go);
  }
  let m = massAt(b, ask, p.y, vec2f(rnd(G, 1u), rnd(G, 2u) * 0.7 + rnd(C, 2u) * 0.3), mix(ask, center, 0.5 * go), drop * go, go);
  // Thin parts have less to lose.
  let limit = m.thick / s;
  // A thin head ends in broken columns that step back, not in a box on a neck.
  let head = go * sat((24.0 - limit) / 9.0);
  big = mix(big, min(big, 0.4), head * smoothstep(17.0, 6.0, m.under / s));
  let worn = head * sat(1.0 - m.under / (15.0 * s)) * (0.05 + 0.42 * rnd(C, 71u) + 0.22 * rnd(CB, 72u)) * limit;
  big = go * (clamp(big, -min(3.2, max(0.02, 0.012 * limit - 0.03) * limit), min(7.5, min(0.36, 0.05 + 0.014 * limit) * limit)) + lips * sat((limit - 7.0) / 13.0));
  split = go * min(split, 0.45 * limit);
  let depth = -m.d;
  if (m.d + min(big, 0.0) * s > 5.0 * s) { return Stone(3.0 * s, G, GB, depth, 0.5, 0.0, fresh, M); }
  // Under soil only what stands at the rim may differ, or the ground would span holes.
  let hold = select(1.0, smoothstep(-3.0, 1.0, m.side), m.soil) * mix(0.45, 1.0, free);
  let broken = b.habit.x * mix(0.45, 1.15, soft(p0 / (21.0 * s), b.seed + 12u));

  // Blocks stand a little proud of each other or a little back, whole beds make ledges, a few blocks have dropped out.
  var back = 2.6 * pow(rnd(G, 5u), 1.3) + 1.0 * pow(rnd(C, 5u), 2.0) + 1.2 * pow(rnd(GB, 5u), 2.0) + 0.9 * pow(rnd(CB, 5u), 2.4) + 0.9 * pow(rnd(bed, 5u), 2.0);
  if (rnd(CB, 6u) < 0.05) { back += 1.5; }
  // Where the stone is rotten the same joints come closer still.
  let t0 = part(u.x / (2.2 * s), b.seed ^ 0x61u, 0.9);
  let t1 = part(u.y / (2.6 * s), b.seed ^ 0x62u, 0.9);
  let t2 = part(yl / (2.9 * s), b.seed ^ 0x63u, 0.9);
  let rotten = smoothstep(0.36, 0.58, soft(p0 / (13.0 * s), b.seed + 17u));
  back += 0.85 * pow(rnd(cellHash(vec3i(i32(t0.x), i32(t1.x), i32(t2.x)), b.seed + 51u), 1u), 2.0) * mix(0.2, 1.0, rotten);
  // What people stand on is carried by whole stone: no chimney runs in under it.
  var whole = 1.0;
  for (var i = 0u; i < b.cuts.y; i++) {
    let c = cuts[b.cuts.x + i];
    if (c.kind != 1u) { continue; }
    let from0 = p.xz - c.a.xy;
    whole = min(whole, smoothstep(1.0, 7.0, boxDistance(vec2f(dot(from0, c.b.xy), dot(from0, vec2f(-c.b.y, c.b.x))), c.a.zw)));
  }
  back = 4.2 * (1.0 - exp(-back / 4.2)) * broken * (0.5 + 0.5 * b.edge.y) * mix(0.35, 1.0, whole) * plain;

  // Cracks along the joints. Each is open on one stretch and all but shut on the next.
  let hu = mixh(mixh(b.seed + 21u, ju.line), jb.great);
  let hv = mixh(mixh(b.seed + 22u, jv.line), jb.great);
  let hb = mixh(mixh(b.seed + 23u, jb.line), ju.great + 31 * jv.great);
  var open = crack(ju.near / s, 1.3, 0.45 + 1.0 * pow(rnd(hu, 1u), 1.6)) + crack(jv.near / s, 1.3, 0.45 + 1.0 * pow(rnd(hv, 1u), 1.6)) + crack(jb.near / s, 1.0, 0.32 + 0.95 * pow(rnd(hb, 1u), 2.0));
  // Great joints have worn into chimneys here and there: they part one buttress from the next, right to the foot.
  let cu = rnd(mixh(b.seed + 31u, ju.greatLine), 1u);
  let cv = rnd(mixh(b.seed + 32u, jv.greatLine), 1u);
  open += (crack(ju.nearGreat / s, 2.6 + 2.6 * cu, 6.0 * pow(cu, 1.8)) + crack(jv.nearGreat / s, 2.6 + 2.6 * cv, 6.0 * pow(cv, 1.8))) * whole * mix(1.0, 0.25, go);
  let x0 = min(u.x / s - t0.y * 2.2, t0.z * 2.2 - u.x / s);
  let x1 = min(u.y / s - t1.y * 2.6, t1.z * 2.6 - u.y / s);
  let x2 = min(yl / s - t2.y * 2.9, t2.z * 2.9 - yl / s);
  open += (crack(x0, 0.6, 0.42) + crack(x1, 0.6, 0.42) + crack(x2, 0.5, 0.34)) * mix(0.15, 1.0, rotten);
  open *= b.edge.y * mix(1.0, plain, 0.75);

  // Thin beds, weathered out by hand's breadths, clearer on some stretches than on others.
  let thinBed = part(yl / (1.25 * s), b.seed ^ 0x99u, 0.9);
  let lines = smoothstep(0.38, 0.62, soft(p0 / (17.0 * s), b.seed + 14u));
  let leaf0 = 0.26 * rnd(mixh(b.seed + 41u, i32(thinBed.x)), 1u) * (0.25 + 0.75 * lines);

  var f = m.d + (back + open + leaf0 * mix(1.0, 0.4, fresh)) * s * hold + (big + split) * s;
  let few0 = sat(0.15 + 0.045 * limit);
  f += facets(p0 / (7.0 * s), b.seed + 68u) * 2.7 * s * go * mix(1.0, 0.70, fresh) * few0 + worn * s;
  if (go > 0.0) {
    // What breaks a sheet at arm's length and more: lumps a man high that have cracked off along slanting faces, and
    // two sets of cracks that keep to neither the joints nor the beds, open here and shut there.
    let lump0 = facets(vec3f(p0.x, p0.y * 0.62, p0.z) / (3.1 * s), b.seed + 74u);
    let bent = noise3(p0 / (7.0 * s), b.seed + 75u) * 1.5;
    let c0 = part((yl / s + 0.85 * u.x / s - 0.55 * u.y / s + bent.x) / 6.5, b.seed + 76u, 0.9);
    let c1 = part((0.75 * yl / s - 0.9 * u.x / s + 0.7 * u.y / s + bent.y) / 8.5, b.seed + 77u, 0.9);
    let x3 = min((yl / s + 0.85 * u.x / s - 0.55 * u.y / s + bent.x) - c0.y * 6.5, c0.z * 6.5 - (yl / s + 0.85 * u.x / s - 0.55 * u.y / s + bent.x));
    let x4 = min((0.75 * yl / s - 0.9 * u.x / s + 0.7 * u.y / s + bent.y) - c1.y * 8.5, c1.z * 8.5 - (0.75 * yl / s - 0.9 * u.x / s + 0.7 * u.y / s + bent.y));
    let gape = smoothstep(0.40, 0.62, soft(p0 / (9.0 * s), b.seed + 78u));
    f += go * s * few0 * (lump0 * 1.7 + (crack(x3, 0.8, 0.85) + crack(x4, 0.8, 0.95)) * gape + 0.5 * (rnd(mixh(b.seed + 79u, i32(c0.x)), i32ToSlab(c1.x)) - 0.3) * (1.0 - 0.5 * fresh));
  }
  if (chock.w > 0.0) {
    let stuck = length(vec3f(chock.x, chock.y, m.d / s + 0.45 * chock.z + big)) - chock.z * 0.8;
    f = min(f, mix(9.0, stuck + facets(p0 / (1.6 * s), b.seed + 67u) * 0.7, step(0.5, go)) * s);
  }
  f += (noise1(p0 / (5.2 * s), b.seed + 15u) * 0.7 + noise1(p0 / (1.9 * s), b.seed + 16u) * 0.22) * s * hold * mix(1.0, 0.55, fresh);
  if (m.soil) {
    // Under soil the stone keeps low, breaks through here and there, and stands bare along the rim.
    let bare = smoothstep(0.58, 0.72, soft(vec3f(p0.x, 0.0, p0.z) / 12.0, b.seed + 31u));
    f = max(f, (p0.y - soil.x - mix(-0.7, 0.5 + 1.0 * rnd(C, 60u), smoothstep(-5.0, -1.0, soil.y)) - bare * (0.75 + 0.55 * rnd(G, 61u) + 0.35 * rnd(C, 61u))) * 0.95);
  }
  f -= 3.0 * s * smoothstep(5.5 * s, 10.0 * s, depth);
  let edge = smoothstep(1.3 * s, 0.0, min(min(ju.near, jv.near), jb.near));
  return Stone(f, G, GB, depth, broken * mix(1.0, plain, 0.6), edge, fresh, M);
}

/** The needle under the bridge: one column the weather has eaten into. origin = middle of its top. */
const WAIST = array<vec2f, 10>(vec2f(0.0, 7.5), vec2f(5.0, 7.3), vec2f(9.0, 6.4), vec2f(14.0, 4.5), vec2f(20.0, 3.1), vec2f(28.0, 4.1), vec2f(37.0, 3.4), vec2f(48.0, 4.8), vec2f(66.0, 5.9), vec2f(118.0, 9.5));
fn needleAxis(b: Body, dm: f32) -> vec2f {
  // A bow in the lean, so that it never quite looks held up.
  return b.origin.xz + b.lean * dm + vec2f(sin(dm * 0.05 + 0.4), sin(dm * 0.066 + 2.0)) * 1.3 * smoothstep(3.0, 18.0, dm);
}
fn stack(b: Body, p0: vec3f) -> Stone {
  let p = p0 + noise3(p0 / 9.0, b.seed) * 0.8 + noise3(p0 / 2.9, b.seed + 3u) * 0.22;
  let dm = b.origin.y - p.y;
  let q = p.xz - needleAxis(b, dm);
  var R = WAIST[9].y;
  for (var i = 9u; i > 0u; i--) {
    let a = WAIST[i - 1u]; let c = WAIST[i];
    if (dm < c.x) { R = mix(a.y, c.y, smoothstep(a.x, c.x, max(dm, 0.0))); }
  }
  // Hard and soft beds: the soft ones have gone back under the hard ones, all the way round.
  let yl = p.y + dot(q, vec2f(0.10, -0.07));
  let layer = part(yl / b.size.w, b.seed, 0.95);
  let h = mixh(b.seed, i32(layer.x));
  let toUp = layer.z * b.size.w - yl;
  let toLow = yl - layer.y * b.size.w;
  let calm = smoothstep(1.5, 8.0, dm);
  let under = pow(rnd(mixh(b.seed, i32(layer.x) + 1), 50u), 1.6);
  let below = pow(rnd(h, 50u), 1.6);
  R += (rnd(h, 3u) - 0.5) * 0.7 * calm - (0.15 + 1.25 * under) * exp(-max(toUp, 0.0) / 1.5) * calm - crack(toLow, 0.8, 0.2 + 0.45 * below) * calm;
  // It reaches out under the foot of the first arch.
  R += 2.2 * pow(max(0.0, dot(normalize(q + 1e-3), vec2f(0.33, 0.94))), 4.0) * smoothstep(15.0, 9.0, dm);
  // One outline with worn corners, the same joints from top to foot.
  let ax = vec2f(0.8776, 0.4794);
  var side = -99.0;
  for (var i = 0u; i < 7u; i++) {
    let an = f32(i) * 0.8976 + 0.5 * (rnd(b.seed, 10u + i) - 0.5);
    let d = vec2f(ax.x * cos(an) - ax.y * sin(an), ax.y * cos(an) + ax.x * sin(an));
    let out = 0.84 + 0.24 * rnd(b.seed, 20u + i) + 0.20 * noise1(vec3f(f32(i) * 7.3, p.y / 13.0, 1.0), b.seed + 27u);
    side = smax(side, dot(q, d) - R * out, 1.3);
  }
  // Upright cracks, and what lies behind them stands a little back.
  let x = vec2f(dot(q, ax), dot(q, vec2f(-ax.y, ax.x)));
  let j0 = x.x - 0.22 * R; let j1 = x.y + 0.30 * R; let j2 = x.x + 0.62 * R;
  var cuts0 = crack(abs(j0), 0.9, 0.95) + crack(abs(j1), 0.8, 0.75) + crack(abs(j2), 0.7, 0.55);
  let big = mixh(b.seed + 71u, i32(floor(layer.x / 2.0)));
  let block = mixh(big, i32(j0 > 0.0) + 2 * i32(j1 > 0.0));
  cuts0 += 0.55 * pow(rnd(block, 1u), 1.5);
  let thinBed = part(yl / 0.8, b.seed ^ 0x99u, 0.9);
  cuts0 += 0.20 * rnd(mixh(b.seed + 41u, i32(thinBed.x)), 1u) + noise1(p0 / 1.6, b.seed + 16u) * 0.25;
  // Where it is thinnest the cracks are shallow: nothing shows through.
  var f = side + cuts0 * calm * sat(R / 6.0);
  // The top is worn uneven round the seat of the pavilion.
  f = smax(f, p.y - b.origin.y + 0.5 - facets(p0 / 2.4, b.seed + 8u) * 1.6 - 0.5 * soft(p0 / 3.0, b.seed + 7u), 0.5);
  return Stone(f, b.seed, big, -side, 0.6, smoothstep(1.0, 0.0, min(min(abs(j0), abs(j1)), min(toUp, toLow))), 0.0, b.seed);
}

/** One loose stone about 1 m in radius: a lump cut by planes, its corners rubbed off. */
fn lump(b: Body, p0: vec3f) -> Stone {
  let q = p0 - b.origin + noise3(p0 / 0.9, b.seed) * 0.16;
  let long = vec3f(1.15 - 0.45 * rnd(b.seed, 1u), 0.72 + 0.2 * rnd(b.seed, 2u), 1.05 - 0.35 * rnd(b.seed, 3u));
  var f = (length(q / long) - 1.0) * 0.8;
  let blunt = 0.05 + 0.22 * rnd(b.seed, 4u);
  for (var i = 0u; i < 13u; i++) {
    let h = h1(b.seed + 131u * i);
    let n = normalize(vec3f(rnd(h, 1u), rnd(h, 2u), rnd(h, 3u)) * 2.0 - 1.0 + 1e-3);
    // Where the plane would have to stand to just touch the lump, then in by a bit.
    let touch = length(n * long);
    f = smax(f, dot(q, n) - touch * (0.60 + 0.34 * rnd(h, 4u)), blunt);
  }
  f += facets(p0 / 0.42, b.seed + 5u) * 0.10 + facets(p0 / 0.17, b.seed + 6u) * 0.022;
  return Stone(f, b.seed, b.seed, 0.0, 0.5, 0.0, 0.0, b.seed);
}

const STAIR = array<vec2f, 11>(vec2f(142.0, -21.0), vec2f(130.0, -9.0), vec2f(120.0, -3.2), vec2f(110.0, 2.4), vec2f(100.0, 8.6), vec2f(90.0, 14.1), vec2f(80.0, 19.7), vec2f(70.0, 26.0), vec2f(60.0, 31.4), vec2f(50.0, 37.0), vec2f(45.0, 40.0));
fn stairAt(z: f32) -> f32 {
  if (z >= 142.0) { return -21.0 - (z - 142.0) * 0.8; }
  for (var i = 1u; i < 11u; i++) {
    if (z >= STAIR[i].x) { return mix(STAIR[i].y, STAIR[i - 1u].y, (z - STAIR[i].x) / (STAIR[i - 1u].x - STAIR[i].x)); }
  }
  return 40.0;
}

fn cutInto(b: Body, p: vec3f, f0: f32) -> f32 {
  var f = f0;
  for (var i = 0u; i < b.cuts.y; i++) {
    let c = cuts[b.cuts.x + i];
    if (c.kind == 1u) {
      // A level seat. a = centre xz, ext size; b = axis, corner radius, thickness; p0 = height.
      let r = p.xz - c.a.xy;
      let d = boxDistance(vec2f(dot(r, c.b.xy), dot(r, vec2f(-c.b.y, c.b.x))), c.a.zw - c.b.z) - c.b.z;
      let rough = facets(p / 1.3, 51u) * 0.5;
      f = max(f, -max(d + rough, c.p0 - p.y));
      // Where a mountain tells a story what carries the floor is no box: it draws in below and is broken like the rest.
      let below = c.p0 - p.y;
      let draws = select(0.0, 0.42 * max(below - 0.9, 0.0) + (facets(p / 3.6, 81u) * 2.4 + 0.5) * smoothstep(0.7, 2.6, below), b.habit.w > 0.0);
      f = min(f, max(max(d - 0.3 + rough + draws, p.y - c.p0), below - c.b.w));
    } else if (c.kind == 2u) {
      // The great stair's channel.
      let y = stairAt(p.z) - 0.4;
      let d = max(abs(p.x) - c.p0, 44.0 - p.z);
      let rough = facets(p / 1.7, 52u) * 0.7;
      f = max(f, -max(d + rough * smoothstep(0.2, 2.5, p.y - y), y - p.y));
      f = min(f, max(max(d - 1.0 + rough, p.y - y), y - 9.0 - p.y));
    } else if (c.kind == 3u) {
      // One broad dressed face towards +z. a = centre, b = ext size and feather.
      let q = abs(p.xy - c.a.xy) - c.b.xy + noise3(vec3f(p.xy / 7.0, 0.0), 61u).xy * 2.0;
      let d = length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0);
      let face = p.z - c.a.z + noise1(vec3f(p.xy / 6.0, 0.0), 62u) * 0.25;
      let k = smoothstep(c.b.z, 0.0, d);
      if (k > 0.0) { f = mix(f, face, k); }
    } else if (c.kind == 4u) {
      // Air: nothing may stand here. a = centre xz, ext size; p0 = from this height up.
      let d = boxDistance(p.xz - c.a.xy, c.a.zw);
      f = max(f, -max(d + facets(p / 2.0, 53u), c.p0 + noise1(p / 5.0, 54u) - p.y));
    } else if (c.kind == 5u) {
      // A way along a crest. a = both ends (xz), b = their heights; p0 = half its width, p1 = how deep it is solid.
      let ab = c.a.zw - c.a.xy;
      let t = sat(dot(p.xz - c.a.xy, ab) / dot(ab, ab));
      let d = distance(p.xz, c.a.xy + ab * t) - c.p0 + facets(p / 1.2, 55u) * 0.35;
      let y = mix(c.b.x, c.b.y, t);
      f = max(f, -max(d, y - p.y));
      f = min(f, max(max(d - 0.25, p.y - y), y - c.p1 - p.y));
    } else if (c.kind == 6u) {
      // A crack out of one point. a = where, b = which way; p0 = length, p1 = width at the start, p2 = depth there.
      let r = p.xz - c.a.xz;
      let to = dot(r, c.b.xy);
      let k = sat(to / c.p0);
      let off = dot(r, vec2f(-c.b.y, c.b.x)) + (noise1(vec3f(p.x, p.y * 0.25, p.z) / 4.6, 56u) * 3.0 + noise1(vec3f(p.x, p.y * 0.4, p.z) / 1.5, 57u) * 0.9) * sat(to / 3.0);
      let down = c.a.y - p.y;
      let wide = 0.5 * c.p1 * pow(1.0 - k, 0.7) * mix(1.25, 0.25, sat(down / c.p2)) + facets(p / 0.8, 58u) * 0.12;
      f = max(f, -max(max(abs(off) - wide, down - c.p2 * (1.0 - 0.8 * k)), max(-to - 0.4, to - c.p0)));
    } else if (c.kind == 7u) {
      // One dressed face. a = centre, b = which way it looks and half its sides; p0 = feather.
      let r = p.xz - c.a.xz;
      let out0 = dot(r, c.b.xy);
      let q = abs(vec2f(dot(r, vec2f(-c.b.y, c.b.x)), p.y - c.a.y)) - c.b.zw + noise3(p / 5.0, 61u).xy * 1.2;
      let d = length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0);
      let k = smoothstep(c.p0, 0.0, d) * smoothstep(16.0, 12.0, abs(out0));
      if (k > 0.0) { f = mix(f, out0 + noise1(p / 5.0, 62u) * 0.3 + noise1(p / 1.6, 63u) * 0.08, k); }
    } else if (c.kind == 8u) {
      // A round hole into a wall. a = centre, b = which way it looks; p0 = radius, p1 = how far it reaches out, p2 = in.
      let r = p.xz - c.a.xz;
      let to = dot(r, c.b.xy);
      f = max(f, -max(length(vec2f(dot(r, vec2f(-c.b.y, c.b.x)), p.y - c.a.y)) - c.p0, max(to - c.p1, -to - c.p2)));
    } else if (c.kind == 9u) {
      // A slot open to the sky. a = its floor, b = which way it runs out, how its floor climbs inwards, how it widens
      // upwards; p0 = half its width, p1 = how far it reaches out, p2 = in.
      let r = p.xz - c.a.xz;
      let to = dot(r, c.b.xy);
      let y = c.a.y + c.b.z * max(-to, 0.0);
      // Where it widens upwards it is no work of people: it wanders, closes here and there and opens again.
      let wild = select(0.0, 1.0, c.b.w > 0.0);
      let bend = noise3(vec3f(c.a.x + p.x * 0.4, p.y, c.a.z + p.z * 0.4) / 26.0, 69u + i);
      let lat = dot(r, vec2f(-c.b.y, c.b.x)) + noise1(p / 9.0, 64u) * 2.4 * sat(-to / 6.0) + wild * (bend.x * 7.0 + noise1(p / 6.5, 70u) * 2.6);
      let rough = facets(p / 1.6, 65u) * min(0.6, 0.12 * c.p0) + wild * facets(p / 4.2, 71u) * 1.5;
      let half0 = c.p0 * mix(1.0, sat(0.75 + 1.7 * bend.y), wild) + c.b.w * max(p.y - y, 0.0);
      f = max(f, -max(max(abs(lat) - half0 + rough, y + rough * 0.6 - p.y), max(to - c.p1, -to - c.p2 * mix(1.0, sat(0.7 + bend.z), wild))));
    } else if (c.kind == 12u) {
      // The mouth of a volcano. a = middle and height of the rim; p0 = its radius, p1 = its depth.
      let r = length(p.xz - c.a.xz) + noise1(p / 11.0, 66u) * 6.0;
      let y = c.a.y - c.p1 * (1.0 - sq0(r / c.p0));
      f = max(f, min((p.y - y + facets(p / 3.0, 67u) * 1.5) * 0.7, c.p0 * 1.25 - r));
    } else if (c.kind == 13u) {
      // A seam that runs down a mountain's flank. a = its middle, b = which way, where it starts; p0 = where it ends,
      // p1 = half its width, p2 = its depth.
      let r = p.xz - c.a.xz;
      let to = dot(r, c.b.xy);
      let off = dot(r, vec2f(-c.b.y, c.b.x)) + noise1(p / 13.0, 68u + i) * 9.0 + noise1(p / 4.5, 78u + i) * 1.6;
      f += c.p2 * smoothstep(c.p1, c.p1 * 0.35, abs(off)) * smoothstep(c.b.z - 6.0, c.b.z, to) * smoothstep(c.p0 + 8.0, c.p0 - 8.0, to);
    }
  }
  return f;
}

/** How far a seam strays to the side, as in rock/stops.mjs. */
fn wander(to: f32, i: f32) -> f32 { return (5.0 * sin(to * 0.055 + i * 1.7) + 2.6 * sin(to * 0.13 + i * 2.9 + 1.0)) * smoothstep(11.0, 36.0, to); }
/** One gully after another round a cone: how deep it is cut here, 0 on the crest between two. u = turns times their number. */
fn gully(u: f32, seed: u32) -> f32 {
  let g = part(u, seed, 0.85);
  let k = abs(2.0 * (u - g.y) / (g.z - g.y) - 1.0);
  return pow(1.0 - k, 1.15) * (0.35 + 0.65 * rnd(mixh(seed, i32(g.x)), 1u));
}
/**
 * A volcano of layered lava and ash. origin = the middle of its mouth at the height of its rim; axis = to the right, seen
 * from where people look at it. The rain has cut sharp gullies that grow in number downhill, old flows stand out as
 * ledges, the seams (cuts of kind 13) run between banks they have built themselves.
 */
fn cone(b: Body, p: vec3f) -> Stone {
  let r = p.xz - b.origin.xz;
  let x = dot(r, b.axis);
  let t = dot(r, vec2f(-b.axis.y, b.axis.x));
  let far = length(r);
  let warp = noise3(p / 38.0, b.seed);
  let a = atan2(x, t);
  let breach = exp(-pow((a + 0.35) / 0.34, 2.0));
  let rim = b.origin.y + 7.0 * noise1(vec3f(cos(a) * 1.9, 4.0, sin(a) * 1.9), b.seed + 3u) + 3.0 * noise1(vec3f(cos(a) * 6.0, 2.0, sin(a) * 6.0), b.seed + 4u) - 13.0 * breach;
  let h = rim - p.y;
  // Right of the front its flank has gone; there the ice begins.
  let lost = smoothstep(-0.22, 0.45, a) * (1.0 - smoothstep(2.0, 2.9, a));
  let down = max(h, 0.0);
  var R = 15.0 + (0.60 * down + 0.00125 * down * down) * (1.0 - 0.47 * lost);
  // How much the rain had to work with.
  let grown = smoothstep(4.0, 46.0, down);
  let turns = (a + warp.x * 0.24 * grown) / 6.2831853;
  var worn = gully(turns * 12.0, b.seed + 5u) * 19.0 * grown * (1.0 - 0.35 * smoothstep(90.0, 170.0, down));
  worn += gully(turns * 31.0 + warp.y * 0.5, b.seed + 6u) * 7.0 * smoothstep(14.0, 70.0, down);
  worn += gully(turns * 83.0 + warp.z * 0.8, b.seed + 7u) * 1.7 * smoothstep(3.0, 30.0, down);
  // Beds dip outwards, a little flatter than the slope: hard ones make a step, ash between them is washed back.
  let yl = p.y + 0.52 * far + warp.z * 5.0;
  let bed = part(yl / 9.0, b.seed + 8u, 0.85);
  let id = mixh(b.seed + 9u, i32(bed.x));
  let up = (yl / 9.0 - bed.y) / (bed.z - bed.y);
  let hard = step(0.45, rnd(id, 1u));
  let beds = mix(2.2 - 1.6 * up, -2.6 * smoothstep(0.0, 0.25, up), hard) * (0.4 + 0.8 * rnd(id, 2u));
  // The seams, their banks, and the ground they have filled up on both sides.
  var bank = 0.0;
  for (var i = 0u; i < b.cuts.y; i++) {
    let c = cuts[b.cuts.x + i];
    if (c.kind != 13u) { continue; }
    let from0 = p.xz - c.a.xz;
    let to = dot(from0, c.b.xy);
    let off = abs(dot(from0, vec2f(-c.b.y, c.b.x)) + wander(to, f32(i)));
    let on = smoothstep(c.b.z - 5.0, c.b.z, to) * smoothstep(c.p0 + 6.0, c.p0 - 4.0, to);
    worn *= 1.0 - on * smoothstep(5.5 * c.p1, 2.0 * c.p1, off);
    bank += on * (2.6 * exp(-pow((off - 1.9 * c.p1) / (0.75 * c.p1), 2.0)) - c.p2 * smoothstep(1.25 * c.p1, 0.7 * c.p1, off));
  }
  let chips = facets(p / 4.6, b.seed + 10u) * 2.1 + facets(p / 1.9, b.seed + 11u) * 0.8 + warp.y * 2.0;
  var f = (far - R + worn + beds - bank + chips) * 0.75;
  f = max(f, (p.y - rim + facets(p / 3.4, b.seed + 12u) * 3.0));
  // The mouth.
  f = max(f, min((p.y - (rim - 30.0 + 30.0 * sq0(far / 14.0)) + chips) * 0.7, 17.0 - far));
  return Stone(f, id, mixh(id, i32(floor(turns * 24.0))), -f, hard, 0.0, sat(worn / (1.0 + 13.0 * grown) + 0.5 * bank), u32(clamp(down, 0.0, 255.0)));
}
/** How far a wall of ice has come down q metres in front of its edge: walls and shelves in turn. */
fn icefall(q0: f32, seed: u32) -> f32 {
  let q = max(q0, 0.0) / 9.5;
  let g = part(q, seed, 0.6);
  let k = (q - g.y) / (g.z - g.y);
  return 40.0 * mix(g.y, g.z, select(0.62 + 0.38 * (k - 0.30) / 0.70, 0.62 * k / 0.30, k < 0.30));
}
fn icefallFrom(q: f32, seed: u32) -> f32 { return max(icefall(q, seed) - icefall(0.0, seed), 0.0); }
/**
 * The glacier beside it. origin = the same as the cone's. A cap of old snow, broken along its front into towers where it
 * hangs over walls of blue ice, and a tongue that falls away to the right, torn open across the way it flows.
 */
fn glacier(b: Body, p: vec3f) -> Stone {
  let r = p.xz - b.origin.xz;
  let warp = noise3(vec3f(p.x, p.y * 0.3, p.z) / 24.0, b.seed);
  let x = dot(r, b.axis) - 20.0;
  let y = -dot(r, vec2f(-b.axis.y, b.axis.x)) + 4.0;
  // Heights along its back, and where its front stands.
  var back = 289.0 - 0.012 * x * x - 0.18 * x;
  back = mix(back, 250.0 - 1.22 * (x - 52.0), smoothstep(40.0, 66.0, x)) + 7.0 * noise1(vec3f(x / 15.0, 3.0, y / 40.0), b.seed + 11u);
  let tongue = smoothstep(56.0, 92.0, x);
  // Crevasses: across the flow, bowed; and a second set that parts the ice between them into towers.
  let flow = vec2f(x * mix(0.35, 0.85, tongue) - y * mix(0.94, 0.53, tongue), x * mix(0.94, 0.53, tongue) + y * mix(0.35, 0.85, tongue)) + warp.xy * 7.0;
  let fx = flow.x + 0.004 * flow.y * flow.y;
  let ja = part(fx / 8.2, b.seed + 1u, 0.85);
  let jb = part(flow.y / 9.4, b.seed + 2u + u32(i32(ja.x) & 1), 0.85);
  let block = mixh(mixh(b.seed + 3u, i32(ja.x)), i32(jb.x));
  let torn = max(smoothstep(12.0, -4.0, y) * smoothstep(-2.0, 14.0, x), max(tongue, 0.8 * smoothstep(22.0, 40.0, x)));
  let na = min(fx - ja.y * 8.2, ja.z * 8.2 - fx);
  let nb = min(flow.y - jb.y * 9.4, jb.z * 9.4 - flow.y);
  let front = -15.0 + (rnd(block, 2u) - 0.5) * 6.0 + warp.z * 9.0 - 46.0 * smoothstep(58.0, 120.0, x);
  var top = back - 0.045 * sq0(8.0 - y) * smoothstep(9.0, 7.0, y) - 1.15 * max(y - 16.0, 0.0);
  // No two towers stand equally high, and none stands quite straight.
  let lean0 = (fx - 0.5 * (ja.y + ja.z) * 8.2) * (rnd(block, 5u) - 0.5) * 1.1 + (flow.y - 0.5 * (jb.y + jb.z) * 9.4) * (rnd(block, 6u) - 0.5) * 1.1;
  top += torn * ((pow(rnd(block, 1u), 1.4) - 0.55) * 17.0 + lean0);
  top -= torn * (crack(na, 1.7, 19.0) + crack(nb, 1.3, 13.0)) + (1.0 - torn) * crack(na, 0.8, 5.0);
  let q = front - y;
  top -= mix(icefallFrom(q, b.seed + 12u + u32(max(i32(floor((x + warp.x * 14.0) / 27.0)), 0))), max(q, 0.0) * 1.35, tongue);
  // Towards the fire it has melted back.
  top -= 3.4 * max(4.0 - x + warp.x * 4.0, 0.0);
  // Years lie in it like leaves in a book; the walls break off along upright cracks.
  let year = part((p.y + warp.x * 3.0) / 3.4, b.seed + 4u, 0.9);
  let wall = smoothstep(1.0, -2.0, y - front);
  let across = x + warp.y * 7.0 + 0.12 * p.y * (rnd(mixh(b.seed, i32(floor(p.y / 30.0))), 7u) - 0.5);
  let panes = part(across / 9.0, b.seed + 5u, 0.95);
  let pane = mixh(mixh(b.seed + 6u, i32(panes.x)), i32(floor((p.y + 30.0 * rnd(mixh(b.seed, i32(panes.x)), 3u)) / 24.0)));
  let near = min(across - panes.y * 9.0, panes.z * 9.0 - across);
  // Told as metres the face stands back.
  let broke = wall * (1.0 - 0.6 * tongue) * (4.2 * pow(rnd(pane, 1u), 1.5) + 0.7 * rnd(mixh(b.seed + 7u, i32(year.x)), 1u) + crack(near, 0.7, 1.8 * rnd(pane, 2u)));
  let steep = mix(1.0, 0.24, wall);
  let f = (p.y - top) * steep + broke + facets(p / 5.2, b.seed + 8u) * 2.2 + facets(p / 2.1, b.seed + 9u) * 0.7;
  let deep = max(smoothstep(1.7, 0.5, na), smoothstep(1.3, 0.4, nb)) * torn * smoothstep(1.0, 6.0, top + 14.0 - p.y);
  return Stone(f, block, pane, -f, deep, 0.0, wall, i32ToSlab(x));
}
fn i32ToSlab(x: f32) -> u32 { return u32(clamp(x + 20.0, 0.0, 255.0)); }

fn stoneAt(i: u32, p: vec3f) -> Stone {
  let me = bodies[i];
  if (me.kind == 3u) { return lump(me, p); }
  if (me.kind == 4u) { return cone(me, p); }
  if (me.kind == 5u) { return glacier(me, p); }
  var r: Stone;
  if (me.kind == 2u) {
    r = stack(me, p);
  } else {
    // Ground asks the rock under it at five places: where that is gone the ground drops away. Written as one loop so
    // that the big function stands in the shader once; it takes the driver minutes to build otherwise.
    let isGround = me.kind == 1u;
    var b = me;
    var soil = vec2f(-1e4, 0.0);
    if (isGround || me.ground > 0.0) {
      soil = soilAt(bodies[select(u32(max(me.ground, 1.0)) - 1u, i, isGround)], p);
      if (isGround) { b = bodies[u32(me.edge.x)]; }
    }
    var bare = 0.0;
    let n = select(1u, select(0u, 5u, soil.y > -9.0), isGround);
    for (var k = 0u; k < n; k++) {
      var q = p;
      if (isGround) { q = vec3f(p.x + 0.8 * f32(i32(k == 1u) - i32(k == 2u)), soil.x - 1.1, p.z + 0.8 * f32(i32(k == 3u) - i32(k == 4u))); }
      r = columns(b, q, soil);
      bare += select(0.0, 0.2, r.f > 0.0);
    }
    if (isGround) { return Stone((p.y - soil.x + smoothstep(-3.5, 1.5, soil.y) * 5.0 + max(0.0, soil.y - 1.0) * 2.5 + bare * 2.4) * 0.9, 0u, 0u, soil.x - p.y, 0.0, 0.0, 0.0, 0u); }
  }
  // Fractured skin: broad flakes everywhere, small ones along the broken edges and where the stone is rotten.
  let s = me.scale;
  let amount = me.edge.z * (0.25 + 0.9 * r.broken);
  let rot = smoothstep(0.42, 0.62, soft(p / (11.0 * s), me.seed + 23u));
  if (me.cell < 1.4 * s) {
    let d = facets(p / (4.4 * s), me.seed + 20u);
    r.f += d * mix(0.34, 0.7, smoothstep(0.5, 0.7, me.follow)) * s * amount;
    if (me.cell < 0.8 * s) { r.f += facets(p / (1.35 * s) + d, me.seed + 21u) * s * amount * max(0.22 * rot, 0.42 * r.rim); }
    // Beside the stair the visitor stands an arm's length away.
    if (me.cell < 0.3) { r.f += facets(p / 0.62 + d, me.seed + 22u) * 0.16 * amount + noise1(p / 0.9, me.seed + 24u) * 0.07; }
  }
  r.f = cutInto(me, p, r.f);
  return r;
}
fn field(i: u32, p: vec3f) -> f32 { return stoneAt(i, p).f; }
