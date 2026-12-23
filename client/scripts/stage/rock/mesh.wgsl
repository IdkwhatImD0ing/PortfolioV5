// Dual contouring of one brick of 64 x 64 x 64 cells. Corners, then one point per cell the surface passes
// through, then the quads between them. Cells carry a number that is unique in the whole body, so bricks join
// without any overlap.
struct Job { low: vec3f, cell: f32, base: vec3u, body: u32, grid: vec3u, spare: u32 }
struct Point { x: f32, y: f32, z: f32, id: u32 }
struct Count { points: atomic<u32>, quads: atomic<u32> }
@group(1) @binding(0) var<uniform> job: Job;
@group(1) @binding(1) var<storage, read_write> value: array<f32>;
@group(1) @binding(2) var<storage, read_write> points: array<Point>;
@group(1) @binding(3) var<storage, read_write> quads: array<vec4u>;
@group(1) @binding(4) var<storage, read_write> count: Count;

fn slot(c: vec3u) -> u32 { return c.x + 65u * (c.y + 65u * c.z); }
fn spot(c: vec3f) -> vec3f { return job.low + (vec3f(job.base) + c) * job.cell; }
fn cellId(c: vec3u) -> u32 { return c.x + job.grid.x * (c.y + job.grid.y * c.z); }

@compute @workgroup_size(4, 4, 4) fn corners(@builtin(global_invocation_id) id: vec3u) {
  if (any(id > vec3u(64u))) { return; }
  value[slot(id)] = field(job.body, spot(vec3f(id)));
}

@compute @workgroup_size(4, 4, 4) fn cells(@builtin(global_invocation_id) id: vec3u) {
  if (any(job.base + id >= job.grid)) { return; }
  var inside = 0u;
  var v: array<f32, 8>;
  for (var k = 0u; k < 8u; k++) {
    v[k] = value[slot(id + vec3u(k & 1u, (k >> 1u) & 1u, k >> 2u))];
    if (v[k] < 0.0) { inside |= 1u << k; }
  }
  if (inside == 0u || inside == 255u) { return; }
  // Where the surface crosses the cell's edges, and which way it faces there.
  var A = mat3x3f(); var rhs = vec3f(0.0); var mass = vec3f(0.0); var n = 0.0;
  var P: array<vec3f, 12>; var N: array<vec3f, 12>;
  for (var e = 0u; e < 12u; e++) {
    let axis = e >> 2u;
    let u = e & 1u; let w = (e >> 1u) & 1u;
    var a = vec3u(0u);
    if (axis == 0u) { a = vec3u(0u, u, w); } else if (axis == 1u) { a = vec3u(u, 0u, w); } else { a = vec3u(u, w, 0u); }
    var b = a; b[axis] = 1u;
    let ia = a.x + 2u * a.y + 4u * a.z;
    let ib = b.x + 2u * b.y + 4u * b.z;
    let sa = v[ia] < 0.0;
    if (sa == (v[ib] < 0.0)) { continue; }
    var lo = 0.0; var hi = 1.0;
    let from0 = vec3f(id + a); let dir = vec3f(b) - vec3f(a);
    // Nine halvings, then four samples round the spot for the normal: one loop, so the big function stands here once.
    var g = vec3f(0.0);
    for (var i = 0u; i < 13u; i++) {
      let m = 0.5 * (lo + hi);
      let k = vec3f(select(-1.0, 1.0, i == 9u || i == 12u), select(-1.0, 1.0, i == 11u || i == 12u), select(-1.0, 1.0, i == 10u || i == 12u));
      let v0 = field(job.body, spot(from0 + dir * m) + select(vec3f(0.0), k * job.cell * 0.22, i >= 9u));
      if (i >= 9u) { g += k * v0; } else if ((v0 < 0.0) == sa) { lo = m; } else { hi = m; }
    }
    let q = vec3f(a) + dir * 0.5 * (lo + hi);
    P[u32(n)] = q;
    N[u32(n)] = g / max(length(g), 1e-6);
    mass += q; n += 1.0;
  }
  mass /= n;
  for (var i = 0u; i < u32(n); i++) {
    let m = N[i];
    A += mat3x3f(m * m.x, m * m.y, m * m.z);
    rhs += m * dot(m, P[i] - mass);
  }
  // A weak pull to the middle keeps flat cells from sliding.
  let pull = 0.045 * n;
  A += mat3x3f(vec3f(pull, 0.0, 0.0), vec3f(0.0, pull, 0.0), vec3f(0.0, 0.0, pull));
  let det = determinant(A);
  var x = vec3f(0.0);
  if (abs(det) > 1e-7) {
    x = vec3f(dot(rhs, cross(A[1], A[2])), dot(A[0], cross(rhs, A[2])), dot(A[0], cross(A[1], rhs))) / det;
  }
  let p = spot(vec3f(id) + clamp(mass + x, vec3f(0.02), vec3f(0.98)));
  let at = atomicAdd(&count.points, 1u);
  if (at < arrayLength(&points)) { points[at] = Point(p.x, p.y, p.z, cellId(job.base + id)); }
}

@compute @workgroup_size(4, 4, 4) fn faces(@builtin(global_invocation_id) id: vec3u) {
  if (any(job.base + id >= job.grid)) { return; }
  let here = value[slot(id)] < 0.0;
  let g = job.base + id;
  for (var axis = 0u; axis < 3u; axis++) {
    var step0 = vec3u(0u); step0[axis] = 1u;
    if (here == (value[slot(id + step0)] < 0.0)) { continue; }
    let u = (axis + 1u) % 3u; let w = (axis + 2u) % 3u;
    if (g[u] == 0u || g[w] == 0u) { continue; }
    var du = vec3u(0u); du[u] = 1u;
    var dw = vec3u(0u); dw[w] = 1u;
    var q = vec4u(cellId(g - du - dw), cellId(g - dw), cellId(g), cellId(g - du));
    if (!here) { q = q.wzyx; }
    let at = atomicAdd(&count.quads, 1u);
    if (at < arrayLength(&quads)) { quads[at] = q; }
  }
}
