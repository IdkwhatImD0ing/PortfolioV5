// What the weather has done to each point of the surface: shelter, wear, growth, water, tone.
struct Ask { count: u32, first: u32, bodies: u32, spare: u32 }
struct Vert { x: f32, y: f32, z: f32, n: u32 }
@group(1) @binding(0) var<uniform> ask: Ask;
@group(1) @binding(1) var<storage, read> verts: array<Vert>;
@group(1) @binding(2) var<storage, read_write> made: array<vec4u>;
/** Low and high corner of every body, so far ones are never asked. */
@group(1) @binding(3) var<storage, read> reach: array<vec4f>;

/** What the last question found of the body asked for. */
var<private> found: Stone;
/** Inside anything? With `only` a body's number, inside that one. */
fn world(p: vec3f, only: u32) -> f32 {
  var f = 9.0;
  for (var i = 0u; i < ask.bodies; i++) {
    if (only < ask.bodies) { if (i != only) { continue; } }
    else if (any(p < reach[i * 2u].xyz) || any(p > reach[i * 2u + 1u].xyz)) { continue; }
    let r = stoneAt(i, p);
    // Soil is a layer: where it runs out over the edge of the rock there is nothing under it.
    if (bodies[i].kind == 1u && (r.f < -1.1 || r.depth > 1.3)) { continue; }
    found = r;
    f = min(f, r.f);
    if (f < 0.0) { return f; }
  }
  return f;
}
fn unpackN(v: u32) -> vec3f { return normalize(vec3f(f32(v & 1023u), f32((v >> 10u) & 1023u), f32((v >> 20u) & 1023u)) / 511.5 - 1.0); }
fn frame(n: vec3f) -> mat3x3f {
  let s = select(-1.0, 1.0, n.z >= 0.0);
  let a = -1.0 / (s + n.z);
  let b = n.x * n.y * a;
  return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n);
}
fn byte(x: f32) -> u32 { return u32(sat(x) * 255.0 + 0.5); }

/**
 * Which way the whole wall runs here, not this one block: the surface shader lays the grain of the stone along it.
 * 0 to 63 is half a turn; 128 = no wall to speak of.
 */
fn grainAt(i: u32, p: vec3f) -> u32 {
  let b = bodies[i];
  var g = vec2f(0.0);
  if (b.kind == 2u) { g = p.xz - needleAxis(b, b.origin.y - p.y); }
  else if (b.kind == 0u) {
    let e = 3.5 * b.scale;
    for (var k = 0u; k < 4u; k++) {
      let way = vec2f(f32(i32(k == 0u) - i32(k == 1u)), f32(i32(k == 2u) - i32(k == 3u)));
      g += way * massAt(b, p.xz - b.lean * (p.y - b.origin.y) + way * e, p.y, vec2f(0.5, 0.3), p.xz - b.lean * (p.y - b.origin.y) + way * e, 0.0, 0.0).d;
    }
  }
  if (dot(g, g) < 1e-6) { return 128u; }
  return u32(fract(atan2(g.y, g.x) / 3.14159265 + 1.0) * 64.0) & 63u;
}

@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = ask.first + id.x;
  if (i >= ask.count) { return; }
  let v = verts[i];
  let p = vec3f(v.x, v.y, v.z);
  let n = unpackN(v.n);
  let me = u32(made[i].x);
  let s = bodies[me].scale;
  let cell = bodies[me].cell;
  // Three questions, one loop: the function of the stone is long, and standing here once it builds in half a minute.
  let m = frame(n);
  let start = p + n * max(0.12, cell * 0.35);
  let spin = rnd(cellHash(vec3i(floor(p * 7.0)), 5u), 1u);
  let ball = max(0.55, cell * 1.4);
  let out0 = normalize(vec3f(n.x, 0.0, n.z) + 1e-4) * (0.35 + cell * 0.5);
  var open = 0.0;
  var solid = 0.0;
  var above = 60.0;
  var y = 1.0;
  var t = 0.0;
  var k = 0u;
  loop {
    var q = p;
    var only = 0xffffffffu;
    if (k < 40u) {
      // Shelter: 40 rays over the hemisphere, near steps first.
      let r = sqrt((f32(k) + 0.5) / 40.0);
      let a = (f32(k) * 0.61803399 + spin) * 6.2831853;
      if (t == 0.0) { t = max(0.2, cell * 0.5) * (0.6 + 0.8 * rnd(k + 7u, bitcast<u32>(v.x))); }
      q = start + m * vec3f(r * cos(a), r * sin(a), sqrt(max(0.0, 1.0 - r * r))) * t;
    } else if (k < 64u) {
      // Sticking out or folded in: how much stone lies within a small ball.
      let h = cellHash(vec3i(i32(k) - 40, 3, 9), 77u);
      q = p + normalize(vec3f(rnd(h, 1u), rnd(h, 2u), rnd(h, 3u)) * 2.0 - 1.0 + 1e-4) * ball * pow(rnd(h, 4u), 0.33);
    } else if (k < 86u) {
      // Water comes over the first edge above and stains what is under it.
      q = p + vec3f(0.0, y, 0.0) - out0 * 1.4;
    } else {
      q = p - n * max(0.1, cell * 0.2);
      only = me;
    }
    let f = world(q, only);
    if (k < 40u) {
      if (f < 0.0) { open += sat(t / (16.0 * s)); k++; t = 0.0; }
      else { t *= 1.62; if (t > 16.0 * s) { open += 1.0; k++; t = 0.0; } }
    } else if (k < 64u) {
      if (f < 0.0) { solid += 1.0; }
      k++;
    } else if (k < 86u) {
      if (f > 0.0) { above = y; k = 86u; } else { y *= 1.22; k++; }
    } else { break; }
  }
  let st = found;
  open /= 40.0;
  solid /= 24.0;
  var wear = 0.8 * smoothstep(0.42, 0.14, solid);
  let crack = smoothstep(0.55, 0.85, solid);

  // Only where: the surface shader draws the tongues themselves, finer than these points lie apart.
  let seep = soft(vec3f(p.x, p.y * 0.35, p.z) / (9.0 * s), 301u);
  let sheer = smoothstep(0.62, 0.25, abs(n.y));
  var wet = sheer * smoothstep(0.36, 0.60, seep + 0.10 * crack) * mix(0.25, 1.0, exp(-above / (22.0 * s)));
  wet = max(wet, crack * 0.35 * smoothstep(0.5, 0.2, open));

  // Moss and turf: level places that catch soil, deepest where a wall stands behind.
  let shade = sat(0.35 + 0.65 * dot(n, normalize(vec3f(0.55, 0.0, 0.83))));
  let level = smoothstep(0.55, 0.86, n.y);
  let damp = soft(p / (9.0 * s), 303u) * 0.65 + soft(p / (2.6 * s), 304u) * 0.35;
  var grow = level * smoothstep(0.42, 0.66, damp + 0.16 * solid) + crack * 0.55 * smoothstep(-0.35, 0.4, n.y) * smoothstep(0.35, 0.6, damp);
  grow += 0.30 * sheer * shade * smoothstep(0.58, 0.78, damp) + 0.25 * wet * smoothstep(0.5, 0.7, damp);

  // Every column weathers to its own tone; iron warms some, lichen greys others, fresh breaks are pale.
  let tone = (rnd(st.column, 51u) - 0.5) * 0.12 + (rnd(st.block, 52u) - 0.5) * 0.12 + noise1(p / (24.0 * s), 305u) * 0.55;
  let iron = smoothstep(0.55, 0.85, soft(p / (17.0 * s), 306u) * 0.7 + rnd(st.column, 53u) * 0.35);
  var tint = vec3f(1.0 + tone) * mix(vec3f(1.0), vec3f(1.17, 0.97, 0.76), iron * 0.85);
  tint *= mix(1.0, 1.16, wear);
  // Where a block has just gone the stone under the overhang is pale and clean.
  tint *= 1.0 + 0.30 * smoothstep(0.80, 0.93, rnd(st.block, 54u)) * (1.0 - grow);
  if (bodies[me].habit.w > 0.0) {
    // What has just gone leaves a pale clean face; old walls are dark with lichen and what the rain brings down.
    let had = 1.0 + (rnd(st.slab, 81u) - 0.5) * 0.24;
    let old = vec3f(0.72, 0.73, 0.73) * (1.0 - 0.22 * smoothstep(0.45, 0.75, soft(vec3f(p.x, p.y * 0.22, p.z) / (5.5 * s), 309u)));
    tint *= had * mix(old, vec3f(1.46, 1.38, 1.27), st.fresh * (1.0 - 0.5 * grow));
    let hue = bodies[me].warm;
    tint *= (1.0 + bodies[me].light) * mix(vec3f(1.0), select(vec3f(0.90, 0.97, 1.08), vec3f(1.12, 0.98, 0.82), hue > 0.0), min(1.0, abs(hue)));
  }
  if (bodies[me].kind == 4u) {
    // Hard lava is dark, the ash the rain carries down the gullies is pale, round the mouth all is burnt red.
    let low = f32(st.slab);
    let burnt = max(smoothstep(40.0, 6.0, low), 0.8 * smoothstep(0.66, 0.8, rnd(st.column, 55u))) * smoothstep(0.25, 0.6, soft(p / 14.0, 310u));
    let ash = sat(st.fresh * 1.5 - 0.2) * (0.6 + 0.4 * soft(p / 6.0, 312u)) * smoothstep(2.0, 26.0, low);
    tint = vec3f(mix(0.66 + 0.34 * rnd(st.column, 56u), 0.26 + 0.2 * rnd(st.block, 57u), st.broken)) * (1.0 + noise1(p / 15.0, 305u) * 0.5);
    tint = mix(tint, vec3f(1.72, 1.70, 1.66), 0.8 * ash);
    tint = mix(tint, vec3f(1.5, 0.56, 0.36), burnt * 0.55);
    tint *= mix(0.72, 0.9, wear);
    wet = 0.0; grow = 0.0;
  }
  if (bodies[me].kind == 5u) {
    // Drawn on marble: old snow on what is level, blue where a wall has broken off, bluer down in the cracks, and grey
    // with dust towards the fire.
    let dust = smoothstep(36.0, 20.0, f32(st.slab)) * 0.65 + smoothstep(0.52, 0.8, soft(vec3f(p.x, p.y * 5.0, p.z) / 15.0, 311u)) * 0.3;
    let new0 = rnd(st.block, 58u);
    let blue = mix(vec3f(0.66, 1.02, 1.36), vec3f(0.26, 0.66, 1.10), new0);
    tint = mix(vec3f(1.50, 1.60, 1.86), blue, st.fresh * smoothstep(0.86, 0.5, n.y));
    tint = mix(tint, vec3f(0.20, 0.56, 0.98), max(st.broken, 0.7 * crack));
    tint = mix(tint, vec3f(0.62, 0.60, 0.62), dust * (1.0 - 0.6 * st.broken));
    tint *= 0.94 + 0.12 * rnd(st.block, 59u);
    wet = 0.0; grow = 0.0; wear = 0.0;
  }
  if (bodies[me].kind == 1u) { tint = vec3f(1.0 + noise1(p / 9.0, 307u) * 0.35); grow = smoothstep(0.38, 0.6, damp); wet = 0.0; }
  made[i] = vec4u(byte(open * 1.12) | (byte(wear) << 8u) | (byte(grow) << 16u) | (byte(wet) << 24u),
    byte(tint.x * 0.5) | (byte(tint.y * 0.5) << 8u) | (byte(tint.z * 0.5) << 16u) | (grainAt(me, p) << 24u), 1u, bitcast<u32>(solid));
}
/** Soil needs stone close under it: 1 in the third word where it has some. */
@compute @workgroup_size(64) fn holds(@builtin(global_invocation_id) id: vec3u) {
  let i = ask.first + id.x;
  if (i >= ask.count) { return; }
  let p = vec3f(verts[i].x, verts[i].y, verts[i].z);
  let b = bodies[u32(made[i].x)];
  let g = soilAt(b, p);
  var ok = g.y < -7.0;
  if (!ok && g.x - p.y <= 1.5) {
    for (var k = 0u; k < 2u && !ok; k++) { ok = field(u32(b.edge.x), p - vec3f(0.0, 0.8 + 0.7 * f32(k), 0.0)) < 0.0; }
  }
  made[i] = vec4u(0u, 0u, select(0u, 1u, ok), 0u);
}

// Top surface on a grid, for the height map and for places where things can stand.
struct Sheet { low: vec2f, step0: f32, size: u32, top: f32, bottom: f32, row: u32, spare: u32 }
@group(1) @binding(4) var<uniform> sheet: Sheet;
@group(1) @binding(5) var<storage, read_write> heights: array<vec2f>;
@compute @workgroup_size(8, 8) fn tops(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= sheet.size || id.y >= sheet.size) { return; }
  let at = sheet.low + (vec2f(id.xy) + 0.5) * sheet.step0;
  var best = sheet.bottom;
  var who = -1.0;
  for (var i = 0u; i < ask.bodies; i++) {
    let a = reach[i * 2u].xyz; let b = reach[i * 2u + 1u].xyz;
    if (at.x < a.x || at.y < a.z || at.x > b.x || at.y > b.z) { continue; }
    let st = max(1.0, bodies[i].cell * 1.2);
    // Down in steps until inside, then six halvings between the last two.
    var h = min(sheet.top, b.y);
    var lo = 0.0; var hi = 0.0; var halvings = 0u;
    for (var k = 0u; k < 430u; k++) {
      if (halvings == 0u && h < max(best, a.y)) { break; }
      let inside = field(i, vec3f(at.x, h, at.y)) < 0.0;
      if (halvings == 0u) {
        if (inside) { lo = h; hi = h + st; halvings = 1u; } else { h -= st; }
      } else {
        if (inside) { lo = h; } else { hi = h; }
        halvings++;
      }
      if (halvings > 6u) { if (lo > best) { best = lo; who = f32(i); } break; }
      if (halvings > 0u) { h = 0.5 * (lo + hi); }
    }
  }
  heights[id.x + id.y * sheet.size] = vec2f(best, who);
}
